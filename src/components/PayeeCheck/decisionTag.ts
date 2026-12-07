import type { PayoutDecision } from '@/payee/payout';

/** The decision in words and color. The word always carries the meaning. */
export const DECISION_TAG: Record<
  PayoutDecision,
  { text: string; tone: 'green' | 'yellow' | 'red' }
> = {
  ALLOW: { text: 'Allow', tone: 'green' },
  HOLD: { text: 'Hold', tone: 'yellow' },
  BLOCK: { text: 'Block', tone: 'red' },
};
