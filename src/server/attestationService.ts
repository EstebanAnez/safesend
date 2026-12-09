import { randomBytes } from 'node:crypto';
import type { Address, Hex } from 'viem';
import {
  buildAttestCall,
  buildRegisterSchemaCall,
  buildRevokeCall,
  checkPublishable,
  dropStaleAttestation,
  easscanUrl,
  findAttestation,
  findRevocation,
  PAYEE_SCHEMA_UID,
  publishProblemText,
  withAttestationSalt,
} from '@/payee/attestation';
import type { Call } from '@/payee/attestation';
import { payeeView } from '@/payee/views';
import type { PayeeView } from '@/payee/views';
import { sameAddress } from '@/risk/address';
import { audit } from './audit';
import type { ReceiptReader, SchemaChecker } from './chain';
import type { ServiceResult } from './payeeService';
import type { PayeeStore } from './store/types';

/**
 * Publishing a verification onchain (D34). The payer's own wallet sends the
 * transaction (no server key); the server only prepares the calls and then
 * believes the chain, not the browser: it reads the receipt itself and
 * records the stamp only if EAS emitted Attested for our schema, from the
 * org's payer, to the payee's verified wallet.
 */

const fail = (status: number, message: string) => ({ ok: false as const, status, message });

export interface AttestationPlan {
  /** The wallet that must send the calls: the stamp's attester. */
  payer: Address;
  /** Register the schema first (only the very first stamp ever), then attest. */
  calls: Call[];
  registersSchema: boolean;
}

export async function planAttestation(
  store: PayeeStore,
  schema: SchemaChecker,
  params: { orgId: string; payeeId: string },
): Promise<ServiceResult<AttestationPlan>> {
  const [org, payee] = await Promise.all([
    store.getOrg(params.orgId),
    store.getPayee(params.orgId, params.payeeId),
  ]);
  if (!org || !payee) return fail(404, 'No such payee.');
  const problem = checkPublishable(payee);
  if (problem) return fail(400, publishProblemText(problem));

  // The salt is made once per payee and kept, so a retried plan builds the same call.
  const salted = withAttestationSalt(payee, `0x${randomBytes(32).toString('hex')}`);
  if (salted !== payee) await store.savePayee(salted);

  let registered: boolean;
  try {
    registered = await schema.isRegistered(PAYEE_SCHEMA_UID);
  } catch {
    return fail(503, 'Couldn’t reach Base Sepolia to check the schema. Try again.');
  }
  return {
    ok: true,
    value: {
      payer: org.payerAddress,
      calls: [...(registered ? [] : [buildRegisterSchemaCall()]), buildAttestCall(org, salted)],
      registersSchema: !registered,
    },
  };
}

function isReceiptNotFound(e: unknown): boolean {
  return (
    e instanceof Error &&
    (e.name === 'TransactionReceiptNotFoundError' || e.name === 'TransactionNotFoundError')
  );
}

export async function recordAttestation(
  store: PayeeStore,
  reader: ReceiptReader,
  params: { orgId: string; payeeId: string; txHash: Hex; now: number },
): Promise<ServiceResult<PayeeView>> {
  const [org, payee] = await Promise.all([
    store.getOrg(params.orgId),
    store.getPayee(params.orgId, params.payeeId),
  ]);
  if (!org || !payee) return fail(404, 'No such payee.');
  const verified = payee.verified;
  if (!verified) return fail(400, publishProblemText('not-verified'));

  let receipt: Awaited<ReturnType<ReceiptReader['getTransactionReceipt']>>;
  try {
    receipt = await reader.getTransactionReceipt({ hash: params.txHash });
  } catch (e) {
    if (isReceiptNotFound(e)) return fail(409, 'The transaction isn’t mined yet. Try again.');
    return fail(503, 'Couldn’t read the transaction from Base Sepolia. Try again.');
  }
  if (receipt.status !== 'success') return fail(400, 'That transaction failed onchain.');

  const uid = findAttestation(receipt.logs, {
    attester: org.payerAddress,
    recipient: verified.address,
  });
  if (!uid) {
    return fail(
      400,
      'That transaction has no SafeSend attestation from the payer wallet to this payee’s verified address.',
    );
  }
  if (verified.attestation?.uid === uid) return { ok: true, value: payeeView(payee) };
  if (verified.attestation) return fail(409, publishProblemText('already-published'));

  // The payee must still be at the address the stamp names (it can't have changed mid-flight).
  const current = await store.getPayee(params.orgId, params.payeeId);
  if (!current?.verified || !sameAddress(current.verified.address, verified.address)) {
    return fail(409, 'The payee’s address changed while the stamp was being published.');
  }
  const updated = {
    ...current,
    verified: {
      ...current.verified,
      attestation: { uid, txHash: params.txHash, attestedAt: params.now },
    },
  };
  await store.savePayee(updated);
  await audit(store, {
    orgId: org.id,
    kind: 'attestation-published',
    payeeId: payee.id,
    at: params.now,
    summary: `${payee.name}'s verified wallet published onchain (EAS attestation)`,
    data: { address: verified.address, uid, txHash: params.txHash, link: easscanUrl(uid) },
  });
  return { ok: true, value: payeeView(updated) };
}

// --- Revoking a stale stamp (after an address change) ---------------------------

export async function planRevocation(
  store: PayeeStore,
  params: { orgId: string; payeeId: string; uid: Hex },
): Promise<ServiceResult<AttestationPlan>> {
  const [org, payee] = await Promise.all([
    store.getOrg(params.orgId),
    store.getPayee(params.orgId, params.payeeId),
  ]);
  if (!org || !payee) return fail(404, 'No such payee.');
  if (!(payee.staleAttestations ?? []).some((s) => s.uid === params.uid)) {
    return fail(400, 'That stamp isn’t waiting to be revoked.');
  }
  return {
    ok: true,
    value: {
      payer: org.payerAddress,
      calls: [buildRevokeCall(params.uid)],
      registersSchema: false,
    },
  };
}

export async function recordRevocation(
  store: PayeeStore,
  reader: ReceiptReader,
  params: { orgId: string; payeeId: string; uid: Hex; txHash: Hex; now: number },
): Promise<ServiceResult<PayeeView>> {
  const [org, payee] = await Promise.all([
    store.getOrg(params.orgId),
    store.getPayee(params.orgId, params.payeeId),
  ]);
  if (!org || !payee) return fail(404, 'No such payee.');
  const stale = (payee.staleAttestations ?? []).find((s) => s.uid === params.uid);
  if (!stale) return { ok: true, value: payeeView(payee) };

  let receipt: Awaited<ReturnType<ReceiptReader['getTransactionReceipt']>>;
  try {
    receipt = await reader.getTransactionReceipt({ hash: params.txHash });
  } catch (e) {
    if (isReceiptNotFound(e)) return fail(409, 'The transaction isn’t mined yet. Try again.');
    return fail(503, 'Couldn’t read the transaction from Base Sepolia. Try again.');
  }
  if (receipt.status !== 'success') return fail(400, 'That transaction failed onchain.');
  if (!findRevocation(receipt.logs, { attester: org.payerAddress, uid: params.uid })) {
    return fail(400, 'That transaction doesn’t revoke this stamp.');
  }
  const updated = dropStaleAttestation(payee, params.uid);
  await store.savePayee(updated);
  await audit(store, {
    orgId: org.id,
    kind: 'attestation-revoked',
    payeeId: payee.id,
    at: params.now,
    summary: `${payee.name}'s old onchain stamp revoked (address no longer used)`,
    data: { address: stale.address, uid: params.uid, txHash: params.txHash },
  });
  return { ok: true, value: payeeView(updated) };
}
