import { pad } from 'viem';
import type { Address, Hex, Log } from 'viem';
import { describe, expect, it, vi } from 'vitest';
import { CANONICAL_USDC } from '@/config/chain';
import { TRANSFER_TOPIC } from '@/risk/signer';
import { a, lookalikeOf, SISTER, USER } from '@/test/builders';
import type { ScanReader } from './chain';
import { parseExplorerTransfer, scanLiveWallet } from './walletScan';

const ATTACKER = a('0bad000000000000000000000000000000000bad');
const hash = (n: number): Hex => `0x${n.toString(16).padStart(64, '0')}`;

/** A Blockscout v2 token-transfer item, as the explorer returns it. */
function item(
  n: number,
  from: Address,
  to: Address,
  value: string,
  token: Address = CANONICAL_USDC.address,
) {
  return {
    block_number: 100 + n,
    from: { hash: from },
    to: { hash: to },
    log_index: 0,
    timestamp: '2026-12-08T21:27:52.000000Z',
    token: { address_hash: token, decimals: '6', symbol: 'USDC' },
    total: { decimals: '6', value },
    transaction_hash: hash(n),
  };
}

function transferLog(from: Address, to: Address): Log {
  return {
    address: CANONICAL_USDC.address,
    topics: [TRANSFER_TOPIC, pad(from, { size: 32 }), pad(to, { size: 32 })],
    data: pad('0x0', { size: 32 }),
    logIndex: 0,
  } as unknown as Log;
}

const explorer = (items: unknown[], more = false) =>
  vi.fn(
    async () =>
      new Response(JSON.stringify({ items, next_page_params: more ? { index: 1 } : null })),
  ) as unknown as typeof fetch;

describe('parseExplorerTransfer', () => {
  it('reads the fields the engine needs', () => {
    const t = parseExplorerTransfer(item(1, USER, SISTER, '5000000'));
    expect(t).toMatchObject({
      from: USER,
      to: SISTER,
      value: 5_000_000n,
      decimals: 6,
      blockNumber: 101n,
      blockTime: Date.parse('2026-12-08T21:27:52Z') / 1000,
    });
  });

  it('rejects anything malformed rather than guessing', () => {
    expect(parseExplorerTransfer(null)).toBeNull();
    expect(
      parseExplorerTransfer({ ...item(1, USER, SISTER, '1'), transaction_hash: '0x12' }),
    ).toBeNull();
    expect(
      parseExplorerTransfer({ ...item(1, USER, SISTER, '1'), total: { value: '-1' } }),
    ).toBeNull();
    expect(
      parseExplorerTransfer({ ...item(1, USER, SISTER, '1'), from: { hash: 'nope' } }),
    ).toBeNull();
  });
});

describe('scanLiveWallet', () => {
  const look = lookalikeOf(SISTER, 4, 4);
  const items = [
    item(2, USER, look, '0'), // zero-value poisoning, triggered by the attacker
    item(1, USER, SISTER, '50000000'), // a real send, signed by the wallet
  ];
  const reader: ScanReader = {
    getTransactionReceipt: vi.fn(async ({ hash: h }: { hash: Hex }) =>
      h === hash(1)
        ? { from: USER, logs: [transferLog(USER, SISTER)] }
        : { from: ATTACKER, logs: [transferLog(USER, look)] },
    ),
  };

  it('uses receipts to find who signed, then flags the look-alike', async () => {
    const r = await scanLiveWallet(USER, { fetch: explorer(items, true), reader });
    if (!r.ok) throw new Error('scan failed');
    expect(r.scan.paid).toEqual([SISTER]);
    expect(r.scan.counts.suspectedPoisoning).toBe(1);
    expect(r.scan.entries[0]?.finding).toMatchObject({
      kind: 'suspected-poisoning',
      technique: 'zero-value',
      imitates: SISTER,
    });
    expect(r.scan.coverage).toMatchObject({ kind: 'partial', fromBlock: 101n, toBlock: 102n });
  });

  it('without receipts nothing is trusted, so nothing can be imitated', async () => {
    const failing: ScanReader = {
      getTransactionReceipt: vi.fn(async () => {
        throw new Error('rpc down');
      }),
    };
    const r = await scanLiveWallet(USER, { fetch: explorer(items), reader: failing });
    if (!r.ok) throw new Error('scan failed');
    expect(r.scan.paid).toEqual([]);
    expect(r.scan.counts.signerUnknown).toBe(2);
    expect(r.scan.coverage.kind).toBe('complete');
  });

  it('reports the explorer being down instead of an empty, "clean" scan', async () => {
    const down = vi.fn(
      async () => new Response('oops', { status: 503 }),
    ) as unknown as typeof fetch;
    expect(await scanLiveWallet(USER, { fetch: down, reader })).toEqual({
      ok: false,
      problem: 'explorer-unavailable',
    });
  });
});
