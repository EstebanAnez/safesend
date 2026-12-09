import type { PayoutDecision } from './payout';
import type { AuditEvent } from './types';

/**
 * Risk dashboard (D38): what the payout check has been deciding, computed from
 * the append-only audit log's `payout-decision` entries. Pure: no I/O.
 *
 * It counts checks, not payments: re-checking a row (after a release or a
 * recovery) logs another decision, and the dashboard says so.
 */

/** Plain labels for the deciding reason. Both lookalike codes are one label. */
const REASON_LABEL: Readonly<Record<string, string>> = {
  LOOKALIKE_HIGH_CONFIDENCE: 'Lookalike of a verified payee',
  LOOKALIKE: 'Lookalike of a verified payee',
  INVALID_ADDRESS: 'Invalid address',
  ZERO_ADDRESS: 'The zero address',
  TOKEN_CONTRACT_AS_RECIPIENT: 'The USDC contract itself',
  SELF_SEND: 'The payer’s own wallet',
  WRONG_NETWORK: 'Wrong network',
  WRONG_TOKEN: 'Wrong token',
  INVALID_AMOUNT: 'Invalid amount',
  PAYEE_UNKNOWN: 'Unknown payee',
  PAYEE_UNVERIFIED: 'Payee hasn’t verified yet',
  PAYEE_FROZEN: 'Payee reported “not me”',
  ADDRESS_NOT_VERIFIED: 'Not the verified address',
  ADDRESS_COOLING_OFF: 'New address, cooling off',
  AMOUNT_UNUSUAL: 'Unusual amount',
  AMOUNT_NEEDS_SECOND_APPROVER: 'Waiting for a second approver',
};

export function reasonLabel(code: string): string {
  return REASON_LABEL[code] ?? code;
}

export interface StopReason {
  label: string;
  /** The decision this reason produced (a label never spans both). */
  decision: Exclude<PayoutDecision, 'ALLOW'>;
  count: number;
}

export interface RecentStop {
  id: string;
  at: number;
  decision: Exclude<PayoutDecision, 'ALLOW'>;
  name: string;
  amountUsdc: string;
  reason: string;
}

export interface DecisionSummary {
  /** Number of payout-decision entries. */
  checks: number;
  counts: Record<PayoutDecision, number>;
  /** Where the checks came from: the dashboard or the public API. */
  sources: { dashboard: number; api: number };
  /** Deciding reasons of HOLD and BLOCK checks, most frequent first. */
  stopReasons: StopReason[];
  /** The newest HOLD and BLOCK checks, newest first. */
  recentStops: RecentStop[];
  /** Unix seconds of the oldest and newest check, or null with no checks. */
  firstAt: number | null;
  lastAt: number | null;
}

const isDecision = (v: string | undefined): v is PayoutDecision =>
  v === 'ALLOW' || v === 'HOLD' || v === 'BLOCK';

export function summarizeDecisions(
  events: readonly AuditEvent[],
  recentLimit = 8,
): DecisionSummary {
  const checks = events
    .filter((e) => e.kind === 'payout-decision' && isDecision(e.data.decision))
    .sort((a, b) => a.at - b.at);

  const counts: Record<PayoutDecision, number> = { ALLOW: 0, HOLD: 0, BLOCK: 0 };
  const sources = { dashboard: 0, api: 0 };
  const reasons = new Map<string, StopReason>();
  const stops: RecentStop[] = [];

  for (const e of checks) {
    const decision = e.data.decision as PayoutDecision;
    counts[decision] += 1;
    if (e.data.source === 'api') sources.api += 1;
    else sources.dashboard += 1;
    if (decision === 'ALLOW') continue;

    const code = (e.data.reasons ?? '').split(' ')[0] ?? '';
    const label = reasonLabel(code || 'Unknown');
    const key = `${decision}:${label}`;
    const r = reasons.get(key) ?? { label, decision, count: 0 };
    r.count += 1;
    reasons.set(key, r);
    stops.push({
      id: e.id,
      at: e.at,
      decision,
      name: e.data.name || 'Unknown payee',
      amountUsdc: e.data.amountUsdc ?? '',
      reason: label,
    });
  }

  return {
    checks: checks.length,
    counts,
    sources,
    // Most frequent first; BLOCK before HOLD on a tie, then by label, so the order is stable.
    stopReasons: [...reasons.values()].sort(
      (a, b) =>
        b.count - a.count ||
        (a.decision === b.decision ? 0 : a.decision === 'BLOCK' ? -1 : 1) ||
        a.label.localeCompare(b.label),
    ),
    recentStops: stops.reverse().slice(0, recentLimit),
    firstAt: checks[0]?.at ?? null,
    lastAt: checks[checks.length - 1]?.at ?? null,
  };
}
