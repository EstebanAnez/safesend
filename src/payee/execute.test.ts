import { decodeFunctionData, erc20Abi } from 'viem';
import { describe, expect, it } from 'vitest';
import { CANONICAL_USDC } from '@/config/chain';
import { a } from '@/test/builders';
import { transferLog } from '@/test/transferLog';
import { buildTransferCalls, matchTransfers, reverifyBeforeSigning } from './execute';
import type { PayRow } from './execute';

const PAYER = a('d4a1e0b6c2f39a7845e1d0c3b9f27a6e5c4d8b19');
const TEXTILES = a('abcde00000000000000000000000000000098765');
const CAFE = a('1234500000000000000000000000000000054321');
const rows: PayRow[] = [
  { key: '1', name: 'Textiles Sucre SRL', address: TEXTILES, amount: 1_200_000_000n },
  { key: '2', name: 'Café Yungas', address: CAFE, amount: 260_000_000n },
];

describe('buildTransferCalls', () => {
  it('one canonical-USDC transfer per row, to the row address, for the exact amount', () => {
    const calls = buildTransferCalls(rows);
    expect(calls).toHaveLength(2);
    for (const [i, call] of calls.entries()) {
      expect(call.to).toBe(CANONICAL_USDC.address);
      const decoded = decodeFunctionData({ abi: erc20Abi, data: call.data });
      expect(decoded.functionName).toBe('transfer');
      expect(decoded.args).toEqual([rows[i]!.address, rows[i]!.amount]);
    }
  });
});

describe('reverifyBeforeSigning', () => {
  const allow = (r: PayRow) => ({
    key: r.key,
    decision: 'ALLOW' as const,
    address: r.address,
    amount: r.amount,
  });

  it('passes when every row is still ALLOW at the same address and amount', () => {
    expect(reverifyBeforeSigning(rows, rows.map(allow))).toEqual({ ok: true, rows });
  });

  it('aborts the whole batch when any row changed, and says which', () => {
    const fresh = [allow(rows[0]!), { ...allow(rows[1]!), decision: 'HOLD' as const }];
    expect(reverifyBeforeSigning(rows, fresh)).toEqual({
      ok: false,
      problems: [{ key: '2', name: 'Café Yungas', reason: 'It is now HOLD, not ALLOW.' }],
    });
    const moved = [allow(rows[0]!), { ...allow(rows[1]!), address: TEXTILES }];
    expect(reverifyBeforeSigning(rows, moved).ok).toBe(false);
    const missing = [allow(rows[0]!)];
    expect(reverifyBeforeSigning(rows, missing).ok).toBe(false);
    expect(reverifyBeforeSigning([], []).ok).toBe(false);
  });
});

describe('matchTransfers', () => {
  it('matches each row to a USDC transfer from the payer, to that address, for that amount', () => {
    const logs = [
      transferLog({ from: PAYER, to: CAFE, value: 260_000_000n, logIndex: 5 }),
      transferLog({ from: PAYER, to: TEXTILES, value: 1_200_000_000n, logIndex: 4 }),
    ];
    expect(matchTransfers(logs, PAYER, rows)).toEqual([
      { key: '1', status: 'paid', logIndex: 4 },
      { key: '2', status: 'paid', logIndex: 5 },
    ]);
  });

  it('ignores another token, another sender, the wrong amount, and reuses no log', () => {
    const fake = a('fa4e05dc0000c0a11ed00000000000000000f4e5');
    const logs = [
      transferLog({ token: fake, from: PAYER, to: TEXTILES, value: 1_200_000_000n, logIndex: 1 }),
      transferLog({ from: CAFE, to: TEXTILES, value: 1_200_000_000n, logIndex: 2 }),
      transferLog({ from: PAYER, to: CAFE, value: 250_000_000n, logIndex: 3 }),
    ];
    expect(matchTransfers(logs, PAYER, rows).map((r) => r.status)).toEqual([
      'not-found',
      'not-found',
    ]);
    const twice = [rows[1]!, { ...rows[1]!, key: '3' }];
    const one = [transferLog({ from: PAYER, to: CAFE, value: 260_000_000n, logIndex: 7 })];
    expect(matchTransfers(one, PAYER, twice).map((r) => r.status)).toEqual(['paid', 'not-found']);
  });
});
