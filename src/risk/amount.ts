import type { RiskConfig } from './types';

/**
 * The D11 amount baseline, shared by the consumer engine and Payee Check:
 * the median of past payments to this recipient once there are at least
 * `amountRecipientMinSends` of them, otherwise the median of all past
 * payments once there are at least `amountBaselineMinSends`, otherwise none.
 * Absence of data is not evidence.
 */
export type AmountBaseline = { reference: bigint; scope: 'recipient' | 'global' } | null;

type AmountConfig = Pick<
  RiskConfig,
  'amountAnomalyMultiplier' | 'amountRecipientMinSends' | 'amountBaselineMinSends'
>;

export function amountBaseline(
  toRecipient: readonly bigint[],
  all: readonly bigint[],
  config: AmountConfig,
): AmountBaseline {
  if (toRecipient.length >= config.amountRecipientMinSends) {
    return { reference: medianOf(sortBig(toRecipient)), scope: 'recipient' };
  }
  if (all.length >= config.amountBaselineMinSends) {
    return { reference: medianOf(sortBig(all)), scope: 'global' };
  }
  return null;
}

/** amount > reference × multiplier, in integer math (the multiplier is scaled by 100). */
export function exceedsBaseline(amount: bigint, reference: bigint, config: AmountConfig): boolean {
  const scaled = BigInt(Math.round(config.amountAnomalyMultiplier * 100));
  return amount * 100n > reference * scaled;
}

function sortBig(xs: readonly bigint[]): bigint[] {
  return [...xs].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

export function medianOf(sorted: readonly bigint[]): bigint {
  const mid = Math.floor(sorted.length / 2);
  const hi = sorted[mid] ?? 0n;
  if (sorted.length % 2 === 1) return hi;
  const lo = sorted[mid - 1] ?? 0n;
  return (lo + hi) / 2n;
}
