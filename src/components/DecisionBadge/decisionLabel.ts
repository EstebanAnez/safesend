/**
 * Decision labels and one-liners, word for word from SafeSend-brand/VOICE.md.
 *
 * The middle state has two names because it means two things:
 * - HOLD (payout check, src/payee/payout.ts): "Needs approval". A teammate or
 *   the old wallet resolves it.
 * - WARN (consumer demo, src/risk): "Confirm first". Nobody else approves; the
 *   user confirms (D8), and that step carries its own copy, so there is no line.
 * Only the visible words change: decision codes, API responses and test IDs stay.
 */
export type DecisionKind = 'ALLOW' | 'HOLD' | 'WARN' | 'BLOCK';

export const DECISION_LABEL: Record<DecisionKind, { label: string; line: string | null }> = {
  ALLOW: {
    label: 'Verified payee',
    line: 'Signed by the owner and matches your saved payee.',
  },
  HOLD: {
    label: 'Needs approval',
    line: 'Something changed. A teammate or the old wallet has to approve it.',
  },
  WARN: {
    label: 'Confirm first',
    line: null,
  },
  BLOCK: {
    label: 'Do not send',
    line: 'This address is not the payee you verified.',
  },
};

/** Lookalike warning and address change lines (VOICE.md). */
export const LOOKALIKE_LINE = 'This address looks like one you trust, but it is not the same.';
export const ADDRESS_CHANGE_LINE =
  'A new address only counts when the old verified wallet approves it.';
