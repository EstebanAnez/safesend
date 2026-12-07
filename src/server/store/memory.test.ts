// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { DEMO_ORG, DEMO_PAYEES } from '@/fixtures/payeeDemo';
import type { Invite } from '@/payee/types';
import { MemoryPayeeStore } from './memory';

const invite: Invite = {
  token: 'tok',
  orgId: DEMO_ORG.id,
  payeeId: 'logistica-oruro',
  purpose: 'verify',
  nonce: `0x${'11'.repeat(32)}`,
  issuedAt: 1,
  expiresAt: 2,
  usedAt: null,
};

describe('MemoryPayeeStore', () => {
  it('consumes an invite exactly once (replay protection)', async () => {
    const store = new MemoryPayeeStore();
    await store.saveInvite(invite);
    expect(await store.consumeInvite('tok', 10)).toBe(true);
    expect(await store.consumeInvite('tok', 11)).toBe(false);
    expect((await store.getInvite('tok'))?.usedAt).toBe(10);
    expect(await store.consumeInvite('missing', 10)).toBe(false);
  });

  it('hands out copies, so callers cannot mutate stored state', async () => {
    const store = new MemoryPayeeStore();
    await store.reset({ org: DEMO_ORG, payees: DEMO_PAYEES });
    const [first] = await store.listPayees(DEMO_ORG.id);
    if (!first) throw new Error('seed missing');
    first.name = 'Mallory';
    expect((await store.getPayee(DEMO_ORG.id, first.id))?.name).not.toBe('Mallory');
  });

  it('reset wipes payees, invites, audit and payouts back to the fixtures', async () => {
    const store = new MemoryPayeeStore();
    await store.reset({ org: DEMO_ORG, payees: DEMO_PAYEES });
    await store.saveInvite(invite);
    await store.recordPayout(DEMO_ORG.id, { payeeId: 'cafe-yungas', amount: 5n });
    await store.appendAudit({
      id: 'e1',
      orgId: DEMO_ORG.id,
      at: 1,
      kind: 'payee-created',
      summary: 's',
      data: {},
      engineVersion: 'v',
    });
    await store.savePayee({ ...DEMO_PAYEES[0]!, name: 'Changed' });

    await store.reset({ org: DEMO_ORG, payees: DEMO_PAYEES });
    expect(await store.getInvite('tok')).toBeNull();
    expect(await store.listPayouts(DEMO_ORG.id)).toEqual([]);
    expect(await store.listAudit(DEMO_ORG.id)).toEqual([]);
    expect((await store.listPayees(DEMO_ORG.id)).map((p) => p.name)).toEqual(
      DEMO_PAYEES.map((p) => p.name),
    );
  });
});
