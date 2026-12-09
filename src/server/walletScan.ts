import { getAddress, isAddress, isHash } from 'viem';
import type { Address, Hash, Log } from 'viem';
import { BASE_SEPOLIA_CHAIN_ID, CANONICAL_USDC, EXPLORER_BASE_URL } from '@/config/chain';
import type { HistoryCoverage, HistoryEntry, TxSigner } from '@/domain/types';
import { sameAddress } from '@/risk/address';
import { DEFAULT_RISK_CONFIG } from '@/risk/config';
import { scanWallet } from '@/risk/scan';
import type { WalletScan } from '@/risk/scan';
import { resolveTransferSigner } from '@/risk/signer';
import type { RawLog } from '@/risk/signer';
import type { ScanReader } from './chain';

/**
 * Live wallet scan (D33). Two public sources, each doing what it's good at:
 * - Blockscout (no key) lists the wallet's latest ERC-20 transfers, including
 *   tokens that aren't USDC, which is how counterfeit-token poisoning shows up.
 * - The RPC gives each transaction's receipt: who sent it and its logs, so the
 *   engine's signer rule (D5, ERC-4337 included) decides who authorized each
 *   transfer. Without a receipt the signer is unknown and the entry can't
 *   build trust; it's never guessed from the Transfer event alone.
 */

export const SCAN_PAGE_SIZE = 50;

export interface ExplorerTransfer {
  txHash: Hash;
  logIndex: number;
  blockNumber: bigint;
  blockTime: number | null;
  from: Address;
  to: Address;
  token: Address;
  symbol: string | null;
  decimals: number | null;
  value: bigint;
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

function addressAt(v: unknown): Address | null {
  const hash = isObject(v) ? v.hash : null;
  return typeof hash === 'string' && isAddress(hash, { strict: false }) ? getAddress(hash) : null;
}

function bigintOf(v: unknown): bigint | null {
  if (typeof v === 'number' && Number.isSafeInteger(v) && v >= 0) return BigInt(v);
  if (typeof v === 'string' && /^\d+$/.test(v)) return BigInt(v);
  return null;
}

/** One Blockscout v2 token-transfer item, or null if anything we rely on is missing. */
export function parseExplorerTransfer(item: unknown): ExplorerTransfer | null {
  if (!isObject(item)) return null;
  const from = addressAt(item.from);
  const to = addressAt(item.to);
  const token = isObject(item.token) ? item.token : null;
  const tokenAddress =
    token && typeof token.address_hash === 'string' && isAddress(token.address_hash)
      ? getAddress(token.address_hash)
      : null;
  const total = isObject(item.total) ? item.total : null;
  const value = total ? bigintOf(total.value) : null;
  const blockNumber = bigintOf(item.block_number);
  const logIndex = typeof item.log_index === 'number' ? item.log_index : null;
  const txHash = typeof item.transaction_hash === 'string' ? item.transaction_hash : '';
  if (!from || !to || !tokenAddress || value === null || blockNumber === null) return null;
  if (logIndex === null || !isHash(txHash)) return null;

  const time = typeof item.timestamp === 'string' ? Date.parse(item.timestamp) : NaN;
  const decimals = token ? Number(token.decimals) : NaN;
  return {
    txHash,
    logIndex,
    blockNumber,
    blockTime: Number.isFinite(time) ? Math.floor(time / 1000) : null,
    from,
    to,
    token: tokenAddress,
    symbol: token && typeof token.symbol === 'string' ? token.symbol : null,
    decimals: Number.isInteger(decimals) ? decimals : null,
    value,
  };
}

export function toHistoryEntry(
  t: ExplorerTransfer,
  wallet: Address,
  receipt: { from: Address; logs: readonly RawLog[] } | null,
): HistoryEntry {
  const out = sameAddress(t.from, wallet);
  const signer: TxSigner = receipt
    ? resolveTransferSigner(receipt, t.logIndex)
    : { status: 'unknown' };
  return {
    id: `${t.txHash}:${t.logIndex}`,
    source: 'explorer',
    chainId: BASE_SEPOLIA_CHAIN_ID,
    tokenContract: t.token,
    tokenSymbolClaimed: t.symbol,
    isCanonicalUsdc: sameAddress(t.token, CANONICAL_USDC.address),
    direction: out ? 'out' : sameAddress(t.to, wallet) ? 'in' : 'unknown',
    from: t.from,
    to: t.to,
    counterparty: out ? t.to : t.from,
    amount: t.value,
    tokenDecimals: t.decimals,
    txHash: t.txHash,
    logIndex: t.logIndex,
    txSigner: signer,
    blockNumber: t.blockNumber,
    blockTime: t.blockTime,
    provenance: receipt ? 'verified' : 'inferred',
    confidence: receipt ? 'high' : 'low',
  };
}

function rawLogs(logs: readonly Log[]): RawLog[] {
  return logs.flatMap((l) =>
    l.logIndex === null
      ? []
      : [{ address: l.address, topics: l.topics, data: l.data, logIndex: l.logIndex }],
  );
}

export type ScanOutcome =
  { ok: true; scan: WalletScan } | { ok: false; problem: 'explorer-unavailable' };

export async function scanLiveWallet(
  wallet: Address,
  /** fetch is injectable for tests; the global one otherwise. */
  deps: { fetch?: typeof fetch; reader: ScanReader | null },
): Promise<ScanOutcome> {
  const url = `${EXPLORER_BASE_URL}/api/v2/addresses/${wallet}/token-transfers?type=ERC-20`;
  let body: unknown;
  try {
    const res = await (deps.fetch ?? fetch)(url, {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(15_000),
      cache: 'no-store',
    });
    if (!res.ok) return { ok: false, problem: 'explorer-unavailable' };
    body = await res.json();
  } catch {
    return { ok: false, problem: 'explorer-unavailable' };
  }
  const items = isObject(body) && Array.isArray(body.items) ? body.items : null;
  if (!items) return { ok: false, problem: 'explorer-unavailable' };
  const transfers = items
    .slice(0, SCAN_PAGE_SIZE)
    .map(parseExplorerTransfer)
    .filter((t): t is ExplorerTransfer => t !== null);
  const hasMore = isObject(body) && isObject(body.next_page_params);

  // One receipt per transaction; a failed read leaves that transaction's signer unknown.
  const hashes = [...new Set(transfers.map((t) => t.txHash))];
  const receipts = new Map<string, { from: Address; logs: RawLog[] }>();
  const reader = deps.reader;
  if (reader) {
    const results = await Promise.allSettled(
      hashes.map((hash) => reader.getTransactionReceipt({ hash })),
    );
    results.forEach((r, i) => {
      const hash = hashes[i];
      if (r.status === 'fulfilled' && hash) {
        receipts.set(hash, { from: getAddress(r.value.from), logs: rawLogs(r.value.logs) });
      }
    });
  }

  const history = transfers.map((t) => toHistoryEntry(t, wallet, receipts.get(t.txHash) ?? null));
  return {
    ok: true,
    scan: scanWallet(wallet, history, coverageOf(history, hasMore), DEFAULT_RISK_CONFIG),
  };
}

function coverageOf(history: readonly HistoryEntry[], hasMore: boolean): HistoryCoverage {
  if (!hasMore) return { kind: 'complete', seesNonCanonicalTokens: true };
  const blocks = history.map((h) => h.blockNumber);
  const min = blocks.reduce((a, b) => (b < a ? b : a), blocks[0] ?? 0n);
  const max = blocks.reduce((a, b) => (b > a ? b : a), blocks[0] ?? 0n);
  return {
    kind: 'partial',
    fromBlock: min,
    toBlock: max,
    seesNonCanonicalTokens: true,
    note: `Only the latest ${SCAN_PAGE_SIZE} token transfers were read. Older history wasn't checked.`,
  };
}
