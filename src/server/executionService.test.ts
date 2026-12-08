import type { Hex, Log } from 'viem';
import { describe, expect, it } from 'vitest';
import { DEMO_ATTACK, DEMO_ORG, DEMO_SEED, verifiedAddress } from '@/fixtures/payeeDemo';
import type { PayRow } from '@/payee/execute';
import { transferLog } from '@/test/transferLog';
import type { ReceiptReader } from './chain';
import { confirmExecution } from './executionService';
import { MemoryPayeeStore } from './store/memory';

const TX: Hex = `0x${'ab'.repeat(32)}`;
const PAYER = DEMO_ORG.payerAddress;
const TEXTILES = verifiedAddress('textiles-sucre');
const CAFE = verifiedAddress('cafe-yungas');

const rows: PayRow[] = [
  { key: '1', name: 'Textiles Sucre SRL', address: TEXTILES, amount: 1_200_000_000n },
  { key: '2', name: 'Café Yungas', address: CAFE, amount: 260_000_000n },
];

function reader(
  result: { status: 'success' | 'reverted'; logs: Log[] } | Error,
): ReceiptReader & { calls: number } {
  const r = {
    calls: 0,
    async getTransactionReceipt() {
      r.calls += 1;
      if (result instanceof Error) throw result;
      return result;
    },
  };
  return r;
}

function named(name: string): Error {
  const e = new Error(name);
  e.name = name;
  return e;
}

async function seeded() {
  const store = new MemoryPayeeStore();
  await store.reset(DEMO_SEED);
  return store;
}

const params = { orgId: DEMO_ORG.id, txHash: TX, rows, now: 1_800_000_000 };

describe('confirmExecution (D31)', () => {
  it('records only rows the receipt shows were paid from the payer, once per transaction', async () => {
    const store = await seeded();
    const before = (await store.listPayouts(DEMO_ORG.id)).length;
    const chain = reader({
      status: 'success',
      logs: [transferLog({ from: PAYER, to: TEXTILES, value: 1_200_000_000n, logIndex: 0 })],
    });

    const first = await confirmExecution(store, chain, params);
    expect(first).toMatchObject({
      status: 'recorded',
      rows: [
        { key: '1', paid: true },
        { key: '2', paid: false },
      ],
    });
    expect(first?.link).toContain(`/tx/${TX}`);
    const payouts = await store.listPayouts(DEMO_ORG.id);
    expect(payouts).toHaveLength(before + 1);
    expect(payouts.at(-1)).toEqual({ payeeId: 'textiles-sucre', amount: 1_200_000_000n });
    const executed = (await store.listAudit(DEMO_ORG.id)).filter(
      (e) => e.kind === 'payout-executed',
    );
    expect(executed).toHaveLength(1);
    expect(executed[0]?.data.txHash).toBe(TX);

    // Same transaction again: reported, not recorded twice.
    const again = await confirmExecution(store, chain, params);
    expect(again?.status).toBe('already-recorded');
    expect(await store.listPayouts(DEMO_ORG.id)).toHaveLength(before + 1);
  });

  it('two concurrent confirmations of one transaction record it once', async () => {
    const store = await seeded();
    const before = (await store.listPayouts(DEMO_ORG.id)).length;
    const chain = reader({
      status: 'success',
      logs: [transferLog({ from: PAYER, to: CAFE, value: 260_000_000n, logIndex: 0 })],
    });
    const results = await Promise.all([
      confirmExecution(store, chain, params),
      confirmExecution(store, chain, params),
    ]);
    expect(results.map((r) => r?.status).sort()).toEqual(['already-recorded', 'recorded']);
    expect(await store.listPayouts(DEMO_ORG.id)).toHaveLength(before + 1);
  });

  it('does not count a transfer from another wallet as the org paying', async () => {
    const store = await seeded();
    const chain = reader({
      status: 'success',
      logs: [transferLog({ from: CAFE, to: TEXTILES, value: 1_200_000_000n, logIndex: 0 })],
    });
    const result = await confirmExecution(store, chain, params);
    expect(result?.rows.every((r) => !r.paid)).toBe(true);
  });

  it('a transfer to an address no payee holds is logged but is no one’s payout history', async () => {
    const store = await seeded();
    const before = await store.listPayouts(DEMO_ORG.id);
    const odd: PayRow = { key: '9', name: 'x', address: DEMO_ATTACK.cafeEmailedWallet, amount: 5n };
    const chain = reader({
      status: 'success',
      logs: [transferLog({ from: PAYER, to: odd.address, value: 5n, logIndex: 0 })],
    });
    const result = await confirmExecution(store, chain, { ...params, rows: [odd] });
    expect(result?.rows).toEqual([{ key: '9', paid: true }]);
    expect(await store.listPayouts(DEMO_ORG.id)).toEqual(before);
    expect((await store.listAudit(DEMO_ORG.id)).some((e) => e.kind === 'payout-executed')).toBe(
      true,
    );
  });

  it('pending, reverted and unreadable transactions record nothing and claim nothing', async () => {
    const store = await seeded();
    const before = await store.listPayouts(DEMO_ORG.id);
    expect(
      (await confirmExecution(store, reader(named('TransactionReceiptNotFoundError')), params))
        ?.status,
    ).toBe('pending');
    expect((await confirmExecution(store, reader(new Error('timeout')), params))?.status).toBe(
      'unavailable',
    );
    expect(
      (await confirmExecution(store, reader({ status: 'reverted', logs: [] }), params))?.status,
    ).toBe('reverted');
    expect(await store.listPayouts(DEMO_ORG.id)).toEqual(before);
    // Nothing was claimed, so the mined transaction can still be recorded.
    expect(await store.claimTransaction(TX)).toBe(true);
  });
});
