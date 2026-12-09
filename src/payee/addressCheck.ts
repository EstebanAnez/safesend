import { parseAddress, sameAddress } from '@/risk/address';
import { checkPayout } from './payout';
import type { PayoutContext, PayoutResult } from './payout';

/** 1 USDC: the address is what's checked, so the amount only has to be valid. */
const ANY_AMOUNT = 1_000_000n;

/**
 * The payout check for an address on its own (the homepage): which payee's
 * verified address is it, if any? Same policy as a payout row; only the copy for
 * an unknown address differs, because nobody typed a payee name.
 */
export function checkAddress(address: string, ctx: PayoutContext): PayoutResult {
  const parsed = parseAddress(address);
  const owner = parsed.ok
    ? ctx.payees.find((p) => p.verified && sameAddress(p.verified.address, parsed.address))
    : undefined;
  const result = checkPayout(
    { address, amount: ANY_AMOUNT, ...(owner ? { payeeId: owner.id } : {}) },
    ctx,
  );
  return {
    ...result,
    reasons: result.reasons.map((r) =>
      r.code === 'PAYEE_UNKNOWN'
        ? {
            ...r,
            title: 'No payee has verified this address',
            explanation:
              "It doesn't look like any verified payee's address either. Ask the payee to verify their wallet before you pay it.",
          }
        : r,
    ),
  };
}
