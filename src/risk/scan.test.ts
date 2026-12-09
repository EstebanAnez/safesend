import { describe, expect, it } from 'vitest';
import { DEFAULT_RISK_CONFIG } from './config';
import { groupScanEntries, scanToJson, scanWallet } from './scan';
import type { ScanEntryJson } from './scan';
import {
  a,
  counterfeitFrom,
  dustFrom,
  entry,
  lookalikeOf,
  sendTo,
  SISTER,
  USER,
  zeroValuePoison,
} from '@/test/builders';

const COMPLETE = { kind: 'complete', seesNonCanonicalTokens: true } as const;
const ATTACKER = a('0bad000000000000000000000000000000000bad');
const STRANGER = a('7777700000000000000000000000000000011111');
const EMPLOYER = a('e3e3e00000000000000000000000000000099999');

describe('scanWallet (D33)', () => {
  it('finds dust and zero-value look-alikes of an address the wallet paid', () => {
    const history = [
      sendTo(SISTER, 50_000_000n, 1n),
      dustFrom(lookalikeOf(SISTER, 4, 4), 2n),
      zeroValuePoison(lookalikeOf(SISTER, 3, 5), ATTACKER, 3n),
    ];
    const scan = scanWallet(USER, history, COMPLETE, DEFAULT_RISK_CONFIG);
    expect(scan.paid).toEqual([SISTER]);
    expect(scan.counts).toEqual({
      transfers: 3,
      suspectedPoisoning: 2,
      suspiciousOrigin: 0,
      signerUnknown: 0,
    });
    const [, dust, zero] = scan.entries;
    expect(dust?.finding).toMatchObject({
      kind: 'suspected-poisoning',
      technique: 'dust',
      imitates: SISTER,
      imitatesBecause: 'you-paid-it',
    });
    expect(zero?.finding).toMatchObject({ kind: 'suspected-poisoning', technique: 'zero-value' });
  });

  it('protects people who paid the wallet, without trusting them', () => {
    const history = [
      entry({ counterparty: EMPLOYER, direction: 'in', amount: 900_000_000n, blockNumber: 1n }),
      counterfeitFrom(lookalikeOf(EMPLOYER, 4, 4), 2n),
    ];
    const scan = scanWallet(USER, history, COMPLETE, DEFAULT_RISK_CONFIG);
    expect(scan.paid).toEqual([]);
    expect(scan.paidBy).toEqual([EMPLOYER]);
    expect(scan.entries[1]?.finding).toMatchObject({
      kind: 'suspected-poisoning',
      technique: 'counterfeit-token',
      imitatesBecause: 'it-paid-you',
    });
  });

  it('planted entries that imitate nobody are only "suspicious origin"', () => {
    const scan = scanWallet(USER, [dustFrom(STRANGER)], COMPLETE, DEFAULT_RISK_CONFIG);
    expect(scan.entries[0]?.finding).toEqual({ kind: 'suspicious-origin', technique: 'dust' });
    expect(scan.counts.suspectedPoisoning).toBe(0);
  });

  it('a send with an unknown signer never makes its recipient trusted', () => {
    const relayed = entry({
      counterparty: SISTER,
      direction: 'out',
      txSigner: { status: 'unknown' },
      provenance: 'inferred',
    });
    const scan = scanWallet(USER, [relayed], COMPLETE, DEFAULT_RISK_CONFIG);
    expect(scan.paid).toEqual([]);
    expect(scan.counts.signerUnknown).toBe(1);
  });

  it('JSON: amounts and blocks as strings, signer relative to the wallet', () => {
    const partial = {
      kind: 'partial',
      fromBlock: 5n,
      toBlock: 9n,
      seesNonCanonicalTokens: true,
      note: 'Only the latest 50.',
    } as const;
    const zero = zeroValuePoison(lookalikeOf(SISTER, 4, 4), ATTACKER, 2n);
    const json = scanToJson(scanWallet(USER, [sendTo(SISTER), zero], partial, DEFAULT_RISK_CONFIG));
    expect(json.coverage).toMatchObject({ kind: 'partial', fromBlock: '5', toBlock: '9' });
    expect(json.entries[0]).toMatchObject({ amount: '10000000', signer: 'wallet' });
    expect(json.entries[1]).toMatchObject({ amount: '0', signer: 'someone-else' });
    expect(() => JSON.stringify(json)).not.toThrow();
  });
});

describe('groupScanEntries', () => {
  const base: ScanEntryJson = {
    id: 'a',
    txHash: '0x01',
    direction: 'in',
    counterparty: '0x15e6000000000000000000000000000000008d79',
    tokenSymbol: 'USDC',
    isCanonicalUsdc: true,
    amount: '10000',
    tokenDecimals: 6,
    blockTime: 300,
    signer: 'someone-else',
    finding: { kind: 'suspicious-origin', technique: 'dust' },
  };
  const make = (over: Partial<ScanEntryJson>): ScanEntryJson => ({ ...base, ...over });

  it('folds identical repeats into one group, keeping the newest first', () => {
    const groups = groupScanEntries([
      make({ id: 'a', blockTime: 300 }),
      make({ id: 'b', direction: 'out', signer: 'wallet', finding: { kind: 'normal' } }),
      make({ id: 'c', blockTime: 200, counterparty: '0x15E6000000000000000000000000000000008D79' }),
      make({ id: 'd', blockTime: 100 }),
    ]);
    expect(groups.map((g) => g.entries.map((e) => e.id))).toEqual([['a', 'c', 'd'], ['b']]);
  });

  it('keeps different amounts and tokens apart', () => {
    const groups = groupScanEntries([
      make({ id: 'a' }),
      make({ id: 'b', amount: '20000' }),
      make({ id: 'c', isCanonicalUsdc: false, tokenSymbol: 'USDC' }),
    ]);
    expect(groups).toHaveLength(3);
  });

  it('never groups suspected poisoning', () => {
    const finding = { kind: 'suspected-poisoning' } as ScanEntryJson['finding'];
    const groups = groupScanEntries([make({ id: 'a', finding }), make({ id: 'b', finding })]);
    expect(groups).toHaveLength(2);
  });
});
