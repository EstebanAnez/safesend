import type { PayoutDecision } from '@/payee/payout';
import type { CheckResultJson } from '@/payee/views';
import { DECISION_LABEL } from '@/components/DecisionBadge/decisionLabel';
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
 *   unverified payee needs the payee to verify, not an approval.
 * - BLOCK: only when the row's address isn't the payee's verified address. A bad
 *   amount is blocked for a different reason.
 */
export function decisionLine(result: CheckResultJson, address: string): string | null {
  const lead = result.reasons[0]?.code;
  switch (result.decision) {
    case 'ALLOW':
      if (result.verificationMethod === 'signature') return DECISION_LABEL.ALLOW.line;
      if (result.verificationMethod === 'manual')
        return 'Matches your saved payee. Confirmed manually, not signed by the owner.';
      return 'Matches your saved payee. Seeded demo data, not signed by the owner.';
    case 'HOLD':
      return lead === 'ADDRESS_NOT_VERIFIED' || lead === 'AMOUNT_UNUSUAL'
        ? DECISION_LABEL.HOLD.line
        : null;
    case 'BLOCK': {
      if (lead === 'INVALID_AMOUNT') return null;
      const verified = result.verifiedAddress?.toLowerCase();
      return verified && verified === address.trim().toLowerCase()
        ? null
        : DECISION_LABEL.BLOCK.line;
    }
  }
}
