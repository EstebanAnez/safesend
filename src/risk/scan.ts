import type { Address } from 'viem';
import type { HistoryCoverage, HistoryEntry, PoisoningTechnique } from '@/domain/types';
import { buildProtectedSet, buildTrustAnchors } from './anchors';
import { classifyHistoryEntry } from './history';
import type { CharacterComparison, RiskConfig } from './types';

/**
 * Wallet scan (D33): run the engine over a REAL wallet's history and report
 * what it sees. Pure: the server fetches the history, this decides.
 *
 * - Trusted: addresses the wallet verifiably paid (canonical USDC, non-zero,
 *   signer known to be the wallet, D5), minus anything that first arrived by
 *   planting (D10). No contacts: a scan knows nothing the wallet didn't sign.
 * - Protected: trusted plus verified, above-dust inbound senders (D14).
 * - Each entry is normal, suspected poisoning (planted AND imitates a
 *   protected address, with the character comparison), or suspicious origin
 *   (planted-looking, but imitates nothing we can see).
 */

export type ScanFinding =
  | { kind: 'normal' }
  | {
      kind: 'suspected-poisoning';
      technique: PoisoningTechnique;
      imitates: Address;
      /** Why the imitated address is protected. */
      imitatesBecause: 'you-paid-it' | 'it-paid-you';
      comparison: CharacterComparison;
    }
  | { kind: 'suspicious-origin'; technique: PoisoningTechnique };

export interface ScannedEntry {
  entry: HistoryEntry;
  finding: ScanFinding;
}

export interface WalletScan {
  wallet: Address;
  coverage: HistoryCoverage;
  entries: ScannedEntry[];
  /** Addresses the wallet verifiably paid (the trust set, from history alone). */
  paid: Address[];
  /** Verified, above-dust senders of USDC to the wallet (protected, never trusted). */
  paidBy: Address[];
  counts: {
    transfers: number;
    suspectedPoisoning: number;
    suspiciousOrigin: number;
    /** Entries whose signer couldn't be established: they can't build trust. */
    signerUnknown: number;
  };
}

export function scanWallet(
  wallet: Address,
  history: readonly HistoryEntry[],
  coverage: HistoryCoverage,
  config: RiskConfig,
): WalletScan {
  const trust = buildTrustAnchors([], history, wallet, config);
  const protectedSet = buildProtectedSet(trust, history, config);

  const entries = history.map((entry): ScannedEntry => {
    const c = classifyHistoryEntry(entry, protectedSet, wallet, config);
    if (c.kind === 'normal') return { entry, finding: { kind: 'normal' } };
    if (c.kind === 'suspicious-origin') {
      return { entry, finding: { kind: 'suspicious-origin', technique: c.technique } };
    }
    return {
      entry,
      finding: {
        kind: 'suspected-poisoning',
        technique: c.technique,
        imitates: c.anchor.address,
        imitatesBecause: c.anchor.kind === 'inbound-sender' ? 'it-paid-you' : 'you-paid-it',
        comparison: c.comparison,
      },
    };
  });

  return {
    wallet,
    coverage,
    entries,
    paid: trust.map((t) => t.address),
    paidBy: protectedSet.filter((p) => p.kind === 'inbound-sender').map((p) => p.address),
    counts: {
      transfers: history.length,
      suspectedPoisoning: entries.filter((e) => e.finding.kind === 'suspected-poisoning').length,
      suspiciousOrigin: entries.filter((e) => e.finding.kind === 'suspicious-origin').length,
      signerUnknown: history.filter((e) => e.txSigner.status === 'unknown').length,
    },
  };
}

/** Plain-language name for each planting technique. */
export function techniqueText(t: PoisoningTechnique): string {
  switch (t) {
    case 'dust':
      return 'a tiny "dust" payment you didn’t ask for';
    case 'zero-value':
      return 'a 0 USDC transfer someone else triggered from your wallet';
    case 'counterfeit-token':
      return 'a token that is not real USDC (its name is chosen by whoever made it)';
    case 'after-test-send':
      return 'it appeared right after a test send';
  }
}

// --- JSON shape for the API (bigints as strings) ------------------------------

export interface ScanEntryJson {
  id: string;
  txHash: string;
  direction: HistoryEntry['direction'];
  counterparty: Address;
  tokenSymbol: string | null;
  isCanonicalUsdc: boolean;
  /** Base units as a decimal string. */
  amount: string;
  tokenDecimals: number | null;
  blockTime: number | null;
  signer: 'wallet' | 'someone-else' | 'unknown';
  finding: ScanFinding;
}

export interface WalletScanJson {
  wallet: Address;
  coverage:
    | Exclude<HistoryCoverage, { kind: 'partial' }>
    | {
        kind: 'partial';
        fromBlock: string;
        toBlock: string;
        seesNonCanonicalTokens: boolean;
        note: string;
      };
  entries: ScanEntryJson[];
  paid: Address[];
  paidBy: Address[];
  counts: WalletScan['counts'];
}

export function scanToJson(scan: WalletScan): WalletScanJson {
  const c = scan.coverage;
  return {
    wallet: scan.wallet,
    coverage:
      c.kind === 'partial'
        ? { ...c, fromBlock: c.fromBlock.toString(), toBlock: c.toBlock.toString() }
        : c,
    entries: scan.entries.map(({ entry: e, finding }) => ({
      id: e.id,
      txHash: e.txHash,
      direction: e.direction,
      counterparty: e.counterparty,
      tokenSymbol: e.tokenSymbolClaimed,
      isCanonicalUsdc: e.isCanonicalUsdc,
      amount: e.amount.toString(),
      tokenDecimals: e.tokenDecimals,
      blockTime: e.blockTime,
      signer:
        e.txSigner.status === 'unknown'
          ? 'unknown'
          : e.txSigner.address.toLowerCase() === scan.wallet.toLowerCase()
            ? 'wallet'
            : 'someone-else',
      finding,
    })),
    paid: scan.paid,
    paidBy: scan.paidBy,
    counts: scan.counts,
  };
}

/** Repeated transfers shown as one row (a poisoner often sends the same dust many times). */
export interface ScanEntryGroup {
  key: string;
  /** Newest first, as in the scan. */
  entries: ScanEntryJson[];
}

/**
 * Groups transfers that are the same in every way that matters to a reader:
 * finding, direction, counterparty, token, amount and signer. Suspected
 * poisoning is never grouped, so each one keeps its own row. Groups keep the
 * position of their newest entry.
 */
export function groupScanEntries(entries: readonly ScanEntryJson[]): ScanEntryGroup[] {
  const groups = new Map<string, ScanEntryGroup>();
  for (const e of entries) {
    const key =
      e.finding.kind === 'suspected-poisoning'
        ? `single:${e.id}`
        : [
            e.finding.kind,
            e.direction,
            e.counterparty.toLowerCase(),
            e.isCanonicalUsdc ? 'usdc' : (e.tokenSymbol ?? '?'),
            e.amount,
            e.signer,
          ].join('|');
    const group = groups.get(key);
    if (group) group.entries.push(e);
    else groups.set(key, { key, entries: [e] });
  }
  return [...groups.values()];
}
