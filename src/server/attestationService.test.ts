import { encodeAbiParameters, encodeEventTopics, parseAbiParameters } from 'viem';
import type { Hex, Log } from 'viem';
import { describe, expect, it } from 'vitest';
import { DEMO_ORG, DEMO_SEED } from '@/fixtures/payeeDemo';
import { EAS_ABI, EAS_ADDRESS, PAYEE_SCHEMA_UID } from '@/payee/attestation';
import type { Payee } from '@/payee/types';
import { payeeView } from '@/payee/views';
import { a } from '@/test/builders';
import {
  planAttestation,
  planRevocation,
  recordAttestation,
  recordRevocation,
} from './attestationService';
import type { ReceiptReader, SchemaChecker } from './chain';
import { MemoryPayeeStore } from './store/memory';

const WALLET = a('abcde00000000000000000000000000000098765');
const UID: Hex = `0x${'11'.repeat(32)}`;
const TX: Hex = `0x${'ab'.repeat(32)}`;
const NOW = 1_800_000_000;

const signed: Payee = {
  id: 'rosa',
  orgId: DEMO_ORG.id,
  name: 'Rosa',
  verified: { address: WALLET, verifiedAt: NOW, method: 'signature', signature: '0xdeadbeef' },
  pendingChange: null,
  createdAt: NOW,
};

async function storeWith(payee: Payee = signed) {
  const store = new MemoryPayeeStore();
  await store.reset({ ...DEMO_SEED, payees: [...DEMO_SEED.payees, payee] });
  return store;
}

const schema = (registered: boolean | Error): SchemaChecker => ({
  async isRegistered() {
    if (registered instanceof Error) throw registered;
    return registered;
  },
});

function attested(
  recipient = WALLET,
  attester = DEMO_ORG.payerAddress,
  eventName: 'Attested' | 'Revoked' = 'Attested',
): Log {
  return {
    address: EAS_ADDRESS,
    topics: encodeEventTopics({
      abi: EAS_ABI,
      eventName,
      args: { recipient, attester, schemaUID: PAYEE_SCHEMA_UID },
    }),
    data: encodeAbiParameters(parseAbiParameters('bytes32'), [UID]),
  } as unknown as Log;
}

const reader = (r: { status: 'success' | 'reverted'; logs: Log[] } | Error): ReceiptReader => ({
  async getTransactionReceipt() {
    if (r instanceof Error) throw r;
    return r;
  },
});

const params = { orgId: DEMO_ORG.id, payeeId: 'rosa' };

describe('planAttestation', () => {
  it('registers the schema first only when it does not exist yet', async () => {
    const first = await planAttestation(await storeWith(), schema(false), params);
    expect(first.ok && first.value.calls.length).toBe(2);
    expect(first.ok && first.value.registersSchema).toBe(true);
    const later = await planAttestation(await storeWith(), schema(true), params);
    expect(later.ok && later.value.calls.map((c) => c.to)).toEqual([EAS_ADDRESS]);
    expect(later.ok && later.value.payer).toBe(DEMO_ORG.payerAddress);
  });

  it('makes a random salt once per payee, stores it, and never shows it publicly', async () => {
    const store = await storeWith();
    await planAttestation(store, schema(true), params);
    const salt = (await store.getPayee(DEMO_ORG.id, signed.id))?.attestationSalt;
    expect(salt).toMatch(/^0x[0-9a-f]{64}$/);
    await planAttestation(store, schema(true), params);
    expect((await store.getPayee(DEMO_ORG.id, signed.id))?.attestationSalt).toBe(salt);
    const stored = await store.getPayee(DEMO_ORG.id, signed.id);
    if (!stored || !salt) throw new Error('payee or salt missing');
    expect(JSON.stringify(payeeView(stored))).not.toContain(salt.slice(2));
  });

  it('refuses seeded demo payees and reports an unreachable chain', async () => {
    const store = await storeWith();
    const seeded = await planAttestation(store, schema(true), {
      ...params,
      payeeId: 'textiles-sucre',
    });
    expect(seeded).toMatchObject({ ok: false, status: 400 });
    expect(await planAttestation(store, schema(new Error('rpc')), params)).toMatchObject({
      ok: false,
      status: 503,
    });
  });
});

describe('recordAttestation', () => {
  it('records the stamp only after reading it from the receipt, and logs it', async () => {
    const store = await storeWith();
    const r = await recordAttestation(store, reader({ status: 'success', logs: [attested()] }), {
      ...params,
      txHash: TX,
      now: NOW + 60,
    });
    expect(r.ok).toBe(true);
    const saved = await store.getPayee(DEMO_ORG.id, 'rosa');
    expect(saved?.verified?.attestation).toEqual({ uid: UID, txHash: TX, attestedAt: NOW + 60 });
    const log = await store.listAudit(DEMO_ORG.id);
    expect(log.at(-1)).toMatchObject({ kind: 'attestation-published', payeeId: 'rosa' });

    // Recording the same transaction again is harmless.
    const again = await recordAttestation(
      store,
      reader({ status: 'success', logs: [attested()] }),
      { ...params, txHash: TX, now: NOW + 120 },
    );
    expect(again.ok).toBe(true);
    expect((await store.listAudit(DEMO_ORG.id)).length).toBe(log.length);
  });

  it('believes the chain, not the browser', async () => {
    const store = await storeWith();
    const run = (rd: ReceiptReader) =>
      recordAttestation(store, rd, { ...params, txHash: TX, now: NOW });
    const stranger = a('9999900000000000000000000000000000000001');
    expect(await run(reader({ status: 'success', logs: [attested(stranger)] }))).toMatchObject({
      ok: false,
      status: 400,
    });
    expect(
      await run(reader({ status: 'success', logs: [attested(WALLET, stranger)] })),
    ).toMatchObject({ ok: false, status: 400 });
    expect(await run(reader({ status: 'reverted', logs: [attested()] }))).toMatchObject({
      ok: false,
      status: 400,
    });
    const pending = new Error('pending');
    pending.name = 'TransactionReceiptNotFoundError';
    expect(await run(reader(pending))).toMatchObject({ ok: false, status: 409 });
    expect((await store.getPayee(DEMO_ORG.id, 'rosa'))?.verified?.attestation).toBeUndefined();
  });
});

describe('revoking a stale stamp', () => {
  const stale: Payee = {
    ...signed,
    staleAttestations: [{ uid: UID, address: WALLET, since: NOW }],
  };
  const p = { ...params, uid: UID };

  it('plans a revoke only for a stamp that is waiting for it', async () => {
    const store = await storeWith(stale);
    const plan = await planRevocation(store, p);
    expect(plan.ok && plan.value.calls.map((c) => c.to)).toEqual([EAS_ADDRESS]);
    expect(await planRevocation(await storeWith(), p)).toMatchObject({ ok: false, status: 400 });
  });

  it('drops the stamp only after the chain shows it revoked, and logs it', async () => {
    const store = await storeWith(stale);
    const wrong = await recordRevocation(store, reader({ status: 'success', logs: [attested()] }), {
      ...p,
      txHash: TX,
      now: NOW,
    });
    expect(wrong).toMatchObject({ ok: false, status: 400 });
    const r = await recordRevocation(
      store,
      reader({ status: 'success', logs: [attested(WALLET, DEMO_ORG.payerAddress, 'Revoked')] }),
      { ...p, txHash: TX, now: NOW },
    );
    expect(r.ok).toBe(true);
    expect((await store.getPayee(DEMO_ORG.id, 'rosa'))?.staleAttestations).toEqual([]);
    expect((await store.listAudit(DEMO_ORG.id)).at(-1)?.kind).toBe('attestation-revoked');
  });
});
