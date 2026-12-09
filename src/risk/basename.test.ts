import { zeroAddress } from 'viem';
import { describe, expect, it } from 'vitest';
import { confirmedBasename, isDisplayableBasename, reverseNode } from './basename';

const KARATUM = '0xa4ABfD3E6E4A6f7089DF9038b2AF35f2b7b9Af43';
const OTHER = '0xedC7423225A2afC44375CF36FeFfC4119b484D49';

describe('Basenames display (D39)', () => {
  it('the reverse node uses the Base Sepolia coin type and ignores case', () => {
    // namehash("a4abfd3e6e4a6f7089df9038b2af35f2b7b9af43.80014a34.reverse"), read onchain.
    expect(reverseNode(KARATUM)).toBe(reverseNode(KARATUM.toLowerCase() as `0x${string}`));
    expect(reverseNode(KARATUM)).not.toBe(reverseNode(OTHER));
  });

  it('shows only plain names directly under basetest.eth', () => {
    expect(isDisplayableBasename('karatum.basetest.eth')).toBe(true);
    expect(isDisplayableBasename('blue-heron.basetest.eth')).toBe(true);
    expect(isDisplayableBasename('coinbase.eth')).toBe(false);
    expect(isDisplayableBasename('10101010.detalk-testing.eth')).toBe(false);
    expect(isDisplayableBasename('a.b.basetest.eth')).toBe(false);
    expect(isDisplayableBasename('Karatum.basetest.eth')).toBe(false);
    expect(isDisplayableBasename('kаratum.basetest.eth')).toBe(false); // Cyrillic "а"
    expect(isDisplayableBasename('-x.basetest.eth')).toBe(false);
    expect(isDisplayableBasename('.basetest.eth')).toBe(false);
  });

  it('a name counts only if it resolves forward to the same address', () => {
    expect(confirmedBasename(KARATUM, 'karatum.basetest.eth', KARATUM)).toBe(
      'karatum.basetest.eth',
    );
    expect(
      confirmedBasename(KARATUM, 'karatum.basetest.eth', KARATUM.toLowerCase() as `0x${string}`),
    ).toBe('karatum.basetest.eth');
    // Anyone can write any reverse record: a name pointing elsewhere is not shown.
    expect(confirmedBasename(OTHER, 'karatum.basetest.eth', KARATUM)).toBeNull();
    expect(confirmedBasename(KARATUM, 'karatum.basetest.eth', zeroAddress)).toBeNull();
    expect(confirmedBasename(KARATUM, 'karatum.basetest.eth', null)).toBeNull();
    expect(confirmedBasename(KARATUM, '', KARATUM)).toBeNull();
  });
});
