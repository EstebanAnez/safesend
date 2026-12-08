import { encodeFunctionData, erc20Abi, isAddressEqual, parseEventLogs } from 'viem';
import type { Address, Hex, Log } from 'viem';
import { CANONICAL_USDC } from '@/config/chain';
import type { PayoutDecision } from './payout';

/**
 * Paying the allowed rows (D31). Pure: builds the calls, re-verifies before
 * signing, and matches a transaction's USDC transfers back to rows. The wallet
 * and the chain are reached only from hooks (sending) and the server
 * (confirming).
 */

export interface PayRow {
  key: string;
  name: string;
  address: Address;
  /** USDC base units. */
  amount: bigint;
}

/** One canonical-USDC transfer per row, for a single EIP-5792 wallet_sendCalls. */
export function buildTransferCalls(rows: readonly PayRow[]): { to: Address; data: Hex }[] {
  return rows.map((r) => ({
    to: CANONICAL_USDC.address,
    data: encodeFunctionData({
      abi: erc20Abi,
      functionName: 'transfer',
      args: [r.address, r.amount],
    }),
  }));
}

export interface FreshCheck {
  key: string;
  decision: PayoutDecision;
  address: string;
  amount: bigint;
}

export type Reverified =
  | { ok: true; rows: PayRow[] }
  | { ok: false; problems: { key: string; name: string; reason: string }[] };

/**
 * Immediately before signing, every row about to be paid must still be ALLOW,
 * at the same address and amount, on a fresh check. Any change aborts the
 * WHOLE batch: the person re-checks and sees why (the consumer re-verify
 * principle, D6/reverify.ts, applied to batches).
 */
export function reverifyBeforeSigning(
  reviewed: readonly PayRow[],
  fresh: readonly FreshCheck[],
): Reverified {
  if (reviewed.length === 0)
    return { ok: false, problems: [{ key: '', name: '', reason: 'There is nothing to pay.' }] };
  const byKey = new Map(fresh.map((f) => [f.key, f]));
  const problems: { key: string; name: string; reason: string }[] = [];
  for (const row of reviewed) {
    const now = byKey.get(row.key);
    if (!now) {
      problems.push({ key: row.key, name: row.name, reason: 'It could not be checked again.' });
    } else if (now.decision !== 'ALLOW') {
      problems.push({
        key: row.key,
        name: row.name,
        reason: `It is now ${now.decision}, not ALLOW.`,
      });
    } else if (
      now.address.toLowerCase() !== row.address.toLowerCase() ||
      now.amount !== row.amount
    ) {
      problems.push({
        key: row.key,
        name: row.name,
        reason: 'Its address or amount changed after it was reviewed.',
      });
    }
  }
  return problems.length > 0 ? { ok: false, problems } : { ok: true, rows: [...reviewed] };
}

export type RowOutcome =
  { key: string; status: 'paid'; logIndex: number } | { key: string; status: 'not-found' };

/**
 * Which rows a transaction actually paid: canonical-USDC Transfer events from
 * the payer to the row's address for exactly the row's amount. Each log can
 * pay at most one row, so two identical rows need two transfers.
 */
export function matchTransfers(
  logs: readonly Log[],
  payer: Address,
  rows: readonly PayRow[],
): RowOutcome[] {
  const transfers = parseEventLogs({
    abi: erc20Abi,
    eventName: 'Transfer',
    logs: [...logs],
  }).filter(
    (l) => isAddressEqual(l.address, CANONICAL_USDC.address) && isAddressEqual(l.args.from, payer),
  );
  const used = new Set<number>();
  return rows.map((row) => {
    const hit = transfers.find(
      (l) =>
        !used.has(l.logIndex ?? -1) &&
        isAddressEqual(l.args.to, row.address) &&
        l.args.value === row.amount,
    );
    if (!hit || hit.logIndex === null) return { key: row.key, status: 'not-found' };
    used.add(hit.logIndex);
    return { key: row.key, status: 'paid', logIndex: hit.logIndex };
  });
}
