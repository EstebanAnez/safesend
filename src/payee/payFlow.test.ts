import type { Address, Hex } from 'viem';
import { describe, expect, it } from 'vitest';
import { a } from '@/test/builders';
import type { PayRow } from './execute';
import { UpgradeRejectedError, executePayment } from './payFlow';
import type { PayDeps, PayPhase } from './payFlow';

const PAYER = a('d4a1e0b6c2f39a7845e1d0c3b9f27a6e5c4d8b19');
const OTHER = a('9999900000000000000000000000000000011111');
const rows: PayRow[] = [
  {
    key: '1',
    name: 'Textiles Sucre SRL',
    address: a('abcde00000000000000000000000000000098765'),
    amount: 1_200_000_000n,
  },
  {
    key: '2',
    name: 'Café Yungas',
    address: a('1234500000000000000000000000000000054321'),
    amount: 260_000_000n,
  },
];
const TX1: Hex = `0x${'1'.repeat(64)}`;
const TX2: Hex = `0x${'2'.repeat(64)}`;

function deps(over: Partial<PayDeps> = {}) {
  const phases: PayPhase['kind'][] = [];
  const sent: unknown[] = [];
  const d: PayDeps = {
    recheck: async (r) =>
      r.map((x) => ({ key: x.key, decision: 'ALLOW', address: x.address, amount: x.amount })),
    connectedAddress: () => PAYER,
    usdcBalance: async () => 10_000_000_000n,
    sendCalls: async (calls) => {
      sent.push(calls);
      return 'batch-1';
    },
    waitForCalls: async () => ({ status: 'success', txHashes: [TX1] }),
    record: async (txHash, r) => ({
      status: 'recorded',
      txHash,
      link: `https://explorer/tx/${txHash}`,
      rows: r.map((x) => ({ key: x.key, paid: true })),
    }),
    onPhase: (p) => phases.push(p.kind),
    ...over,
  };
  return { d, phases, sent };
}

describe('executePayment (D31)', () => {
  it('re-checks, approves once, waits, records, in that order', async () => {
    const { d, phases, sent } = deps();
    const end = await executePayment(rows, PAYER, d);
    expect(phases).toEqual(['checking', 'signing', 'confirming', 'recording', 'done']);
    expect(sent).toHaveLength(1);
    expect((sent[0] as unknown[]).length).toBe(2);
    expect(end).toMatchObject({ kind: 'done', outcome: { paidKeys: ['1', '2'], unpaidKeys: [] } });
  });

  it('aborts the whole batch, sending nothing, if any row changed since review', async () => {
    const { d, sent } = deps({
      recheck: async (r) =>
        r.map((x, i) => ({
          key: x.key,
          decision: i === 1 ? 'HOLD' : 'ALLOW',
          address: x.address,
          amount: x.amount,
        })),
    });
    const end = await executePayment(rows, PAYER, d);
    expect(end.kind).toBe('aborted');
    expect(sent).toHaveLength(0);
  });

  it.each<[string, Partial<PayDeps>, RegExp]>([
    ['no wallet', { connectedAddress: () => undefined }, /Connect the payer wallet/],
    ['the wrong wallet', { connectedAddress: () => OTHER as Address }, /not the payer wallet/],
    ['too little USDC', { usdcBalance: async () => 1_000_000n }, /Not enough USDC/],
    ['an unreadable balance', { usdcBalance: async () => null }, /could not be read/],
    ['a failed re-check', { recheck: async () => 'HTTP 401' }, /HTTP 401/],
  ])('sends nothing with %s', async (_label, over, message) => {
    const { d, sent } = deps(over);
    const end = await executePayment(rows, PAYER, d);
    expect(end).toMatchObject({ kind: 'failed', message: expect.stringMatching(message) });
    expect(sent).toHaveLength(0);
  });

  it('a cancelled approval says nothing was paid', async () => {
    const { d } = deps({
      sendCalls: async () => {
        throw new Error('User rejected');
      },
    });
    const end = await executePayment(rows, PAYER, d);
    expect(end).toMatchObject({
      kind: 'failed',
      message: expect.stringMatching(/Nothing was paid/),
    });
  });

  it('a declined smart-account upgrade sends nothing and offers one approval per row', async () => {
    const { d } = deps({
      sendCalls: async () => {
        throw new UpgradeRejectedError();
      },
    });
    const end = await executePayment(rows, PAYER, d);
    expect(end).toMatchObject({ kind: 'failed', offerPerRow: true });
    expect(end.kind === 'failed' && end.message).toMatch(/Nothing was paid/);
  });

  it('a timeout after sending warns against paying twice', async () => {
    const { d } = deps({
      waitForCalls: async () => {
        throw new Error('timeout');
      },
    });
    const end = await executePayment(rows, PAYER, d);
    expect(end).toMatchObject({
      kind: 'failed',
      message: expect.stringMatching(/before paying again/),
    });
  });

  it('merges sequential fallback transactions: a row is paid if any of them paid it', async () => {
    const { d } = deps({
      waitForCalls: async () => ({ status: 'success', txHashes: [TX1, TX2] }),
      record: async (txHash, r) => ({
        status: 'recorded',
        txHash,
        link: '',
        rows: r.map((x, i) => ({ key: x.key, paid: (txHash === TX1) === (i === 0) })),
      }),
    });
    const end = await executePayment(rows, PAYER, d);
    expect(end).toMatchObject({ kind: 'done', outcome: { paidKeys: ['1', '2'], unpaidKeys: [] } });
  });

  it('reports rows the chain did not show as paid', async () => {
    const { d } = deps({
      record: async (txHash, r) => ({
        status: 'recorded',
        txHash,
        link: '',
        rows: r.map((x) => ({ key: x.key, paid: x.key === '1' })),
      }),
    });
    const end = await executePayment(rows, PAYER, d);
    expect(end).toMatchObject({ kind: 'done', outcome: { paidKeys: ['1'], unpaidKeys: ['2'] } });
  });
});
