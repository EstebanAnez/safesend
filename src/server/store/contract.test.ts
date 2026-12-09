// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { DEMO_ORG, DEMO_SEED } from '@/fixtures/payeeDemo';
import type { Invite } from '@/payee/types';
import { FakeRedis } from '@/test/fakeRedis';
import { MemoryPayeeStore } from './memory';
import type { PayeeStore } from './types';
import { AUDIT_CAP, UpstashPayeeStore } from './upstash';

const invite: Invite = {
  token: 'tok',
  orgId: DEMO_ORG.id,
  payeeId: 'logistica-oruro',
  purpose: 'verify',
  nonce: `0x${'11'.repeat(32)}`,
  issuedAt: 1_800_000_000,
  expiresAt: 1_800_003_600,
  usedAt: null,
};

/** The same behaviour from both stores: the dashboard can't tell them apart. */
const stores: [string, () => PayeeStore][] = [
  ['memory', () => new MemoryPayeeStore()],
  ['upstash (fake Redis)', () => new UpstashPayeeStore(new FakeRedis())],
];

describe.each(stores)('PayeeStore contract: %s', (_name, make) => {
  it('seeds, reads and saves payees', async () => {
    const store = make();
    await store.reset(DEMO_SEED);
    expect(await store.getOrg(DEMO_ORG.id)).toEqual(DEMO_ORG);
    expect((await store.listPayees(DEMO_ORG.id)).map((p) => p.id).sort()).toEqual(
      DEMO_SEED.payees.map((p) => p.id).sort(),
    );
    const cafe = (await store.getPayee(DEMO_ORG.id, 'cafe-yungas'))!;
    await store.savePayee({ ...cafe, name: 'Café Yungas SA' });
    expect((await store.getPayee(DEMO_ORG.id, 'cafe-yungas'))?.name).toBe('Café Yungas SA');
    expect(await store.listPayouts(DEMO_ORG.id)).toEqual(DEMO_SEED.payouts.map((p) => ({ ...p })));
  });

  it('consumes an invite exactly once (replay protection)', async () => {
    const store = make();
    await store.reset(DEMO_SEED);
    await store.saveInvite(invite);
    expect(await store.consumeInvite('tok', 10)).toBe(true);
    expect(await store.consumeInvite('tok', 11)).toBe(false);
    expect((await store.getInvite('tok'))?.usedAt).toBe(10);
    expect(await store.consumeInvite('missing', 10)).toBe(false);
  });

  it('two concurrent consumptions: exactly one wins', async () => {
    const store = make();
    await store.reset(DEMO_SEED);
    await store.saveInvite(invite);
    const results = await Promise.all([
      store.consumeInvite('tok', 10),
      store.consumeInvite('tok', 10),
    ]);
    expect(results.filter(Boolean)).toHaveLength(1);
  });

  it('claims a transaction once, case-insensitively, and the claim survives a reset', async () => {
    const store = make();
    await store.reset(DEMO_SEED);
    const tx = '0xAB' + 'cd'.repeat(31);
    const results = await Promise.all([
      store.claimTransaction(tx),
      store.claimTransaction(tx.toLowerCase()),
    ]);
    expect(results.filter(Boolean)).toHaveLength(1);
    await store.reset(DEMO_SEED);
    expect(await store.claimTransaction(tx)).toBe(false);
  });

  it('lets an alert be answered once, even when two answers race', async () => {
    const store = make();
    const results = await Promise.all([
      store.claimAlertAnswer('alert-tok'),
      store.claimAlertAnswer('alert-tok'),
    ]);
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(await store.claimAlertAnswer('other-tok')).toBe(true);
  });

  it('keeps the audit log in order and records payouts', async () => {
    const store = make();
    await store.reset(DEMO_SEED);
    for (const id of ['a', 'b', 'c']) {
      await store.appendAudit({
        id,
        orgId: DEMO_ORG.id,
        at: 1,
        kind: 'payee-created',
        summary: id,
        data: {},
        engineVersion: 'v',
      });
    }
    expect((await store.listAudit(DEMO_ORG.id)).map((e) => e.id)).toEqual(['a', 'b', 'c']);
    await store.recordPayout(DEMO_ORG.id, { payeeId: 'textiles-sucre', amount: 1_200_000_000n });
    expect((await store.listPayouts(DEMO_ORG.id)).at(-1)).toEqual({
      payeeId: 'textiles-sucre',
      amount: 1_200_000_000n,
    });
  });

  it('reset wipes payees, invites, audit and payouts back to the seed', async () => {
    const store = make();
    await store.reset(DEMO_SEED);
    await store.saveInvite(invite);
    await store.consumeInvite('tok', 10);
    await store.appendAudit({
      id: 'x',
      orgId: DEMO_ORG.id,
      at: 1,
      kind: 'payee-created',
      summary: 'x',
      data: {},
      engineVersion: 'v',
    });
    await store.savePayee({
      ...(await store.getPayee(DEMO_ORG.id, 'cafe-yungas'))!,
      name: 'Changed',
    });
    await store.reset(DEMO_SEED);
    expect(await store.getInvite('tok')).toBeNull();
    expect(await store.listAudit(DEMO_ORG.id)).toEqual([]);
    expect((await store.getPayee(DEMO_ORG.id, 'cafe-yungas'))?.name).toBe('Café Yungas');
    expect(await store.listPayouts(DEMO_ORG.id)).toHaveLength(DEMO_SEED.payouts.length);
  });
});

describe('UpstashPayeeStore specifics', () => {
  it('a dashboard poll costs 2 Redis commands', async () => {
    const redis = new FakeRedis();
    const store = new UpstashPayeeStore(redis);
    await store.reset(DEMO_SEED);
    redis.commands = 0;
    await store.getOrg(DEMO_ORG.id);
    await store.listPayees(DEMO_ORG.id);
    expect(redis.commands).toBe(2);
  });

  it(`caps the audit log at the newest ${AUDIT_CAP} entries`, async () => {
    const store = new UpstashPayeeStore(new FakeRedis());
    await store.reset(DEMO_SEED);
    for (let i = 0; i < AUDIT_CAP + 3; i += 1) {
      await store.appendAudit({
        id: String(i),
        orgId: DEMO_ORG.id,
        at: i,
        kind: 'payout-decision',
        summary: '',
        data: {},
        engineVersion: 'v',
      });
    }
    const log = await store.listAudit(DEMO_ORG.id);
    expect(log).toHaveLength(AUDIT_CAP);
    expect(log[0]?.id).toBe('3');
  });
});

describe('store selection (D31)', () => {
  it('uses Redis only on Vercel Production with both KV variables', async () => {
    const { storeKind } = await import('./index');
    const kv = { KV_REST_API_URL: 'https://example.invalid', KV_REST_API_TOKEN: 'x' };
    expect(storeKind({ VERCEL_ENV: 'production', ...kv })).toBe('upstash');
    expect(storeKind({ VERCEL_ENV: 'preview', ...kv })).toBe('memory');
    expect(
      storeKind({ VERCEL_ENV: 'production', KV_REST_API_URL: 'https://example.invalid' }),
    ).toBe('memory');
    expect(storeKind({ NODE_ENV: 'development', ...kv })).toBe('memory');
  });
});
