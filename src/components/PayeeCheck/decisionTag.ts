import type { PayoutDecision } from '@/payee/payout';
import type { CheckResultJson } from '@/payee/views';
import { utcStamp } from '@/payee/payout';
import {
  COOLING_OFF_LINE,
  DECISION_LABEL,
  FROZEN_LINE,
  SECOND_APPROVER_LINE,
} from '@/components/DecisionBadge/decisionLabel';
import type { DecisionKind } from '@/components/DecisionBadge/decisionLabel';

/** Payout decisions as VOICE.md names them. HOLD is "Needs approval" (not the consumer WARN). */
export const DECISION_KIND: Record<PayoutDecision, DecisionKind> = {
  ALLOW: 'ALLOW',
  HOLD: 'HOLD',
  BLOCK: 'BLOCK',
};

export const decisionLabel = (d: PayoutDecision) => DECISION_LABEL[DECISION_KIND[d]].label;

/**
 * The VOICE.md one-liner for a checked row, only where it is true for that row.
 * Where it isn't, the row says what is true instead, or nothing (its first reason
 * already explains it):
 * - ALLOW: "Signed by the owner" only for a signature. Manual and seeded payees
 *   match too, but nobody signed.
 * - HOLD: the line names an approver, so only for a changed address (the old
 *   wallet approves) or an unusual amount (a teammate releases it). An unknown or
 *   unverified payee needs the payee to verify, not an approval. Holds an
 *   approval can't clear get their own line: cooling-off (with the time it
 *   becomes payable, when known), a second approver still needed, and a payee
 *   frozen by "this wasn't me".
 * - BLOCK: only when the row's address isn't the payee's verified address. A bad
 *   amount is blocked for a different reason.
 */
export function decisionLine(
  result: CheckResultJson,
  address: string,
  /** When the payee's new address becomes payable (unix seconds), if known. */
  payableFrom: number | null = null,
): string | null {
  const lead = result.reasons[0]?.code;
  switch (result.decision) {
    case 'ALLOW':
      if (result.verificationMethod === 'signature') return DECISION_LABEL.ALLOW.line;
      if (result.verificationMethod === 'manual')
        return 'Matches your saved payee. Confirmed manually, not signed by the owner.';
      return 'Matches your saved payee. Seeded demo data, not signed by the owner.';
    case 'HOLD':
      switch (lead) {
        case 'ADDRESS_NOT_VERIFIED':
        case 'AMOUNT_UNUSUAL':
          return DECISION_LABEL.HOLD.line;
        case 'ADDRESS_COOLING_OFF':
          return COOLING_OFF_LINE(payableFrom === null ? null : utcStamp(payableFrom));
        case 'AMOUNT_NEEDS_SECOND_APPROVER':
          return SECOND_APPROVER_LINE;
        case 'PAYEE_FROZEN':
          return FROZEN_LINE;
        default:
          return null;
      }
    case 'BLOCK': {
      if (lead === 'INVALID_AMOUNT') return null;
      const verified = result.verifiedAddress?.toLowerCase();
      return verified && verified === address.trim().toLowerCase()
        ? null
        : DECISION_LABEL.BLOCK.line;
    }
  }
}
