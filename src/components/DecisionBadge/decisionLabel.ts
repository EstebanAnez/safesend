/**
 * Decision labels and one-liners, word for word from SafeSend-brand/VOICE.md.
 *
 * The middle state has two names because it means two things:
 * - HOLD (payout check, src/payee/payout.ts): "Needs approval". A teammate or
 *   the old wallet resolves it.
 * - WARN (consumer demo, src/risk): "Confirm first". Nobody else approves; the
 *   user confirms (D8). Its line names the characters, so it is shown only with
 *   the middle-characters confirmation, never with the checkbox.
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
    // Only true for the middle-characters confirmation; the checkbox WARN shows no line (D8).
    line: 'Confirm the characters SafeSend asks for before you send.',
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

/**
 * HOLD lines for holds an approval can't clear, in the same voice, each shown
 * only when that is the row's reason (src/components/PayeeCheck/decisionTag.ts).
 */
export const COOLING_OFF_LINE = (payableFrom: string | null) =>
  payableFrom
    ? `New address. Payable from ${payableFrom} if the payee doesn't report it.`
    : "New address. Payable 48 hours after the change if the payee doesn't report it.";
export const SECOND_APPROVER_LINE = 'Approved once. A second teammate has to approve it too.';
export const FROZEN_LINE = "The payee said this change wasn't them. Call them before you unfreeze.";
