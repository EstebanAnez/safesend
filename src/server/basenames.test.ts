import { namehash, zeroAddress } from 'viem';
import type { Address, Hex } from 'viem';
import { beforeEach, describe, expect, it } from 'vitest';
import { BASENAMES_L2_RESOLVER, reverseNode } from '@/risk/basename';
import { clearBasenameCache, lookupBasename } from './basenames';
import type { NameReader } from './chain';

const KARATUM: Address = '0xa4ABfD3E6E4A6f7089DF9038b2AF35f2b7b9Af43';
const OTHER: Address = '0xedC7423225A2afC44375CF36FeFfC4119b484D49';

/** A fake chain: reverse records and forward records, and a call counter. */
function fakeReader(
  reverse: Record<string, string>,
  forward: Record<string, Address>,
): NameReader & { calls: number } {
  const byNode = new Map<Hex, string>(
    Object.entries(reverse).map(([a, n]) => [reverseNode(a as Address), n]),
  );
  const fwd = new Map<Hex, Address>(Object.entries(forward).map(([n, a]) => [namehash(n), a]));
  const r = {
    calls: 0,
    reverseName: async (node: Hex) => {
      r.calls += 1;
      return byNode.get(node) ?? '';
    },
    resolver: async (node: Hex) => (fwd.has(node) ? BASENAMES_L2_RESOLVER : zeroAddress),
    addr: async (_resolver: Address, node: Hex) => fwd.get(node) ?? zeroAddress,
  };
  return r;
}

describe('lookupBasename (D39)', () => {
  beforeEach(() => clearBasenameCache());

  it('returns a name whose forward record points back to the address', async () => {
    const reader = fakeReader(
      { [KARATUM]: 'karatum.basetest.eth' },
      { 'karatum.basetest.eth': KARATUM },
    );
    expect(await lookupBasename(KARATUM, reader)).toBe('karatum.basetest.eth');
  });

  it('ignores a reverse record that claims someone else’s name', async () => {
    const reader = fakeReader(
      { [OTHER]: 'karatum.basetest.eth' },
      { 'karatum.basetest.eth': KARATUM },
    );
    expect(await lookupBasename(OTHER, reader)).toBeNull();
  });

  it('no name, an unregistered name, or an RPC failure is just "no name"', async () => {
    expect(await lookupBasename(KARATUM, fakeReader({}, {}))).toBeNull();
    clearBasenameCache();
    expect(
      await lookupBasename(KARATUM, fakeReader({ [KARATUM]: 'karatum.basetest.eth' }, {})),
    ).toBeNull();
    clearBasenameCache();
    const failing: NameReader = {
      reverseName: () => Promise.reject(new Error('rpc down')),
      resolver: () => Promise.reject(new Error('rpc down')),
      addr: () => Promise.reject(new Error('rpc down')),
    };
    expect(await lookupBasename(KARATUM, failing)).toBeNull();
  });

  it('caches for 10 minutes', async () => {
    const reader = fakeReader(
      { [KARATUM]: 'karatum.basetest.eth' },
      { 'karatum.basetest.eth': KARATUM },
    );
    await lookupBasename(KARATUM, reader, 0);
    await lookupBasename(KARATUM, reader, 9 * 60_000);
    expect(reader.calls).toBe(1);
    await lookupBasename(KARATUM, reader, 11 * 60_000);
    expect(reader.calls).toBe(2);
  });
});
