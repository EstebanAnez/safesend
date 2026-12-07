import { randomBytes } from 'node:crypto';
import type { Address, Hex } from 'viem';
import {
  VERIFY_INVITE_TTL_SECONDS,
  applyVerification,
  checkVerification,
  continuityErrorText,
} from '@/payee/continuity';
import { verificationTypedData } from '@/payee/eip712';
import type { Invite, Org, Payee } from '@/payee/types';
import { payeeView } from '@/payee/views';
import type { InviteView, OrgState, PayeeView } from '@/payee/views';
import { parseAddress } from '@/risk/address';
import { DEFAULT_RISK_CONFIG } from '@/risk/config';
import { audit } from './audit';
import { verifyPayeeSignature } from './signature';
import type { TypedDataVerifier } from './signature';
import type { PayeeStore } from './store/types';

/**
 * Payee Check orchestration (D25, D26). Route handlers stay thin: they parse
 * the request, check the passcode or rate limit, and call these.
 */

export const NAME_MAX = 80;
/** ERC-6492 wrapped signatures run to a few kilobytes; refuse anything absurd. */
const SIGNATURE_MAX_CHARS = 20_000;

export type ServiceResult<T> =
  { ok: true; value: T } | { ok: false; status: number; message: string };
const fail = (status: number, message: string) => ({ ok: false as const, status, message });

export async function getOrgState(store: PayeeStore, orgId: string): Promise<OrgState | null> {
  const org = await store.getOrg(orgId);
  if (!org) return null;
  const payees = await store.listPayees(orgId);
  // Oldest first; ties keep insertion order (stable sort), so fixtures keep their curated order.
  payees.sort((a, b) => a.createdAt - b.createdAt);
  return { org: { id: org.id, name: org.name }, payees: payees.map(payeeView) };
}

const newToken = () => randomBytes(24).toString('base64url');
const newNonce = (): Hex => `0x${randomBytes(32).toString('hex')}`;
const slug = (name: string) =>
  name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40) || 'payee';

export async function createVerifyInvite(
  store: PayeeStore,
  params: {
    orgId: string;
    payeeId: string;
    now: number;
    expectedAddress?: Address;
    completesChange?: boolean;
  },
): Promise<Invite> {
  const invite: Invite = {
    token: newToken(),
    orgId: params.orgId,
    payeeId: params.payeeId,
    purpose: 'verify',
    nonce: newNonce(),
    issuedAt: params.now,
    expiresAt: params.now + VERIFY_INVITE_TTL_SECONDS,
    usedAt: null,
    ...(params.expectedAddress ? { expectedAddress: params.expectedAddress } : {}),
    ...(params.completesChange ? { completesChange: true } : {}),
  };
  await store.saveInvite(invite);
  await audit(store, {
    orgId: params.orgId,
    kind: 'invite-created',
    payeeId: params.payeeId,
    at: params.now,
    summary: 'Verification link created',
    data: { expiresAt: String(invite.expiresAt) },
  });
  return invite;
}

export async function createPayee(
  store: PayeeStore,
  params: { orgId: string; name: string; expectedAddress?: string; now: number },
): Promise<ServiceResult<{ payee: PayeeView; invite: Invite }>> {
  const name = params.name.trim().replace(/\s+/g, ' ');
  if (name.length === 0) return fail(400, 'Enter the payee’s name.');
  if (name.length > NAME_MAX) return fail(400, `Keep the name under ${NAME_MAX} characters.`);
  const existing = await store.listPayees(params.orgId);
  if (existing.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
    return fail(409, `There is already a payee called ${name}.`);
  }
  let expectedAddress: Address | undefined;
  if (params.expectedAddress?.trim()) {
    const parsed = parseAddress(params.expectedAddress);
    if (!parsed.ok) return fail(400, 'The expected address is not a valid address.');
    expectedAddress = parsed.address;
  }
  let id = slug(name);
  while (existing.some((p) => p.id === id)) id = `${slug(name)}-${randomBytes(2).toString('hex')}`;

  const payee: Payee = {
    id,
    orgId: params.orgId,
    name,
    ...(expectedAddress ? { expectedAddress } : {}),
    verified: null,
    pendingChange: null,
    createdAt: params.now,
  };
  await store.savePayee(payee);
  await audit(store, {
    orgId: params.orgId,
    kind: 'payee-created',
    payeeId: id,
    at: params.now,
    summary: `Payee ${name} added`,
    data: { name, expectedAddress: expectedAddress ?? '' },
  });
  const invite = await createVerifyInvite(store, {
    orgId: params.orgId,
    payeeId: id,
    now: params.now,
  });
  return { ok: true, value: { payee: payeeView(payee), invite } };
}

export async function getInviteView(
  store: PayeeStore,
  token: string,
  now: number,
): Promise<InviteView | null> {
  const invite = await store.getInvite(token);
  if (!invite || invite.purpose !== 'verify') return null;
  const [org, payee] = await Promise.all([
    store.getOrg(invite.orgId),
    store.getPayee(invite.orgId, invite.payeeId),
  ]);
  if (!org || !payee) return null;
  return {
    token,
    state: invite.usedAt !== null ? 'used' : now >= invite.expiresAt ? 'expired' : 'open',
    org,
    payee: { id: payee.id, name: payee.name },
    invite: {
      nonce: invite.nonce,
      issuedAt: invite.issuedAt,
      expiresAt: invite.expiresAt,
      purpose: invite.purpose,
      ...(invite.expectedAddress ? { expectedAddress: invite.expectedAddress } : {}),
      ...(invite.completesChange ? { completesChange: true } : {}),
    },
  };
}

export async function submitVerification(
  store: PayeeStore,
  verifier: TypedDataVerifier | null,
  params: { token: string; wallet: string; signature: string; now: number },
): Promise<ServiceResult<PayeeView>> {
  const { token, now } = params;
  if (!/^0x[0-9a-fA-F]+$/.test(params.signature) || params.signature.length > SIGNATURE_MAX_CHARS) {
    return fail(400, 'That signature is not in a format SafeSend can read.');
  }
  const signature = params.signature as Hex;
  const invite = await store.getInvite(token);
  if (!invite) return fail(404, 'This link is not valid. Ask the payer for a new one.');
  const [org, payee, payees] = await Promise.all([
    store.getOrg(invite.orgId),
    store.getPayee(invite.orgId, invite.payeeId),
    store.listPayees(invite.orgId),
  ]);
  if (!org || !payee) return fail(404, 'This link is not valid. Ask the payer for a new one.');

  const rejected = async (status: number, message: string, reason: string) => {
    await audit(store, {
      orgId: org.id,
      kind: 'verification-rejected',
      payeeId: payee.id,
      at: now,
      summary: `Verification for ${payee.name} refused: ${reason}`,
      data: { wallet: params.wallet.slice(0, 64), reason },
    });
    return fail(status, message);
  };

  const check = checkVerification({
    org,
    payees,
    payeeId: payee.id,
    payee,
    invite,
    wallet: params.wallet,
    now,
    config: DEFAULT_RISK_CONFIG,
  });
  if (!check.ok) {
    const status = check.error.code === 'invite' && check.error.problem === 'used' ? 409 : 400;
    return rejected(status, continuityErrorText(check.error), check.error.code);
  }
  const wallet = check.value;

  const sig = await verifyPayeeSignature({
    address: wallet,
    signature,
    typedData: verificationTypedData(org, payee, invite, wallet),
    verifier,
  });
  if (!sig.ok) {
    // Don't consume the invite when the chain couldn't be asked: the payee can retry.
    if (sig.reason === 'unavailable') {
      return fail(503, 'SafeSend couldn’t check the signature right now. Try again in a moment.');
    }
    return rejected(
      400,
      'This signature doesn’t match the wallet and the request. Try signing again.',
      'bad-signature',
    );
  }

  // Atomic: of two concurrent submissions, only one gets here.
  if (!(await store.consumeInvite(token, now))) {
    return fail(409, 'This link was already used. Ask the payer for a new one.');
  }
  const updated = applyVerification(payee, invite, wallet, signature, now);
  await store.savePayee(updated);
  await audit(store, {
    orgId: org.id,
    kind: invite.completesChange ? 'change-completed' : 'payee-verified',
    payeeId: payee.id,
    at: now,
    summary: invite.completesChange
      ? `${payee.name} moved to a new address, approved by both keys`
      : `${payee.name} verified ${wallet}`,
    data: { address: wallet, signer: sig.kind, method: 'signature' },
  });
  return { ok: true, value: payeeView(updated) };
}

export async function resetDemo(
  store: PayeeStore,
  seed: { org: Org; payees: readonly Payee[] },
  now: number,
) {
  await store.reset(seed);
  await audit(store, {
    orgId: seed.org.id,
    kind: 'demo-reset',
    at: now,
    summary: 'Demo reset to its fixtures',
    data: {},
  });
}
