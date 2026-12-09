import type { Address } from 'viem';
import { BASE_SEPOLIA_CHAIN_ID, CANONICAL_USDC } from '@/config/chain';
import type { Contact } from '@/domain/types';
import { formatUsdc } from '@/lib/amount';
import { parseAddress, sameAddress } from '@/risk/address';
import { amountBaseline, exceedsBaseline } from '@/risk/amount';
import { evaluateRisk } from '@/risk/evaluate';
import { buildNameBook } from '@/risk/names';
import type { Reason, RiskConfig } from '@/risk/types';
import { ADDRESS_CHANGE_COOLING_OFF_SECONDS, coolingOffEndsAt } from './continuity';
import type { Org, Payee, VerificationMethod } from './types';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * "17 Jan 2027, 08:00 UTC". Rounded up to the minute, so the time shown is never
 * earlier than when the row actually becomes payable. Pure: no locale, no time zone.
 */
export function utcStamp(unixSeconds: number): string {
  const d = new Date(Math.ceil(unixSeconds / 60) * 60_000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()] ?? ''} ${d.getUTCFullYear()}, ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} UTC`;
}

/**
 * Payout check (docs/DECISIONS.md D25): every payout row gets ALLOW, HOLD or
 * BLOCK, with plain-language reasons.
 *
 * - BLOCK comes from the engine: an invalid or zero address, the token
 *   contract, the payer itself, the wrong chain or token, or a lookalike of
 *   ANY verified payee (D23: no override). Verified payees are the anchors.
 * - HOLD: the payee is unknown or unverified, the address isn't the one the
 *   payee verified, or the amount is far above this payee's own history (D11,
 *   per payee only: fewer than 3 payouts means no amount signal; D25).
 *   Only the amount HOLD can be released, with a logged note; from
 *   TWO_PERSON_RELEASE_MIN up, two different approvers must sign off (D37).
 * - HOLD (not releasable): the verified address replaced an earlier one less
 *   than 48 hours ago (cooling-off, D32).
 * - HOLD (not releasable): the payee reported an address change as "not me" (D35).
 * - ALLOW: a verified payee, the exact verified address, nothing else.
 */

export type PayoutDecision = 'ALLOW' | 'HOLD' | 'BLOCK';

export type PayoutCode =
  | 'INVALID_AMOUNT'
  | 'PAYEE_UNKNOWN'
  | 'PAYEE_UNVERIFIED'
  | 'ADDRESS_NOT_VERIFIED'
  | 'ADDRESS_COOLING_OFF'
  | 'PAYEE_FROZEN'
  | 'AMOUNT_UNUSUAL'
  | 'AMOUNT_RELEASED'
  | 'AMOUNT_NEEDS_SECOND_APPROVER'
  | 'FIRST_PAYOUT'
  | 'VERIFIED_MATCH';

export interface PayoutReason {
  code: PayoutCode | Reason['code'];
  severity: 'block' | 'hold' | 'info';
  title: string;
  explanation: string;
  /** Lookalike BLOCKs carry the engine's character comparison for the UI. */
  evidence?: Reason['evidence'];
}

export interface PayoutRow {
  /** Either the payee id or the name as written in the batch (matched exactly, ignoring case). */
  payeeId?: string;
  name?: string;
  address: string;
  /** USDC base units (6 decimals). */
  amount: bigint;
  memo?: string;
  chainId?: number;
  tokenContract?: Address;
}

export interface PayoutContext {
  org: Org;
  payees: readonly Payee[];
  /** Past payouts actually executed by this org, for the amount rule. */
  history: readonly { payeeId: string; amount: bigint }[];
  config: RiskConfig;
  /** Unix seconds: the cooling-off period on a changed address is measured against it (D32). */
  now: number;
  /** An approver released this row's amount HOLD (never any other HOLD, never a BLOCK). */
  amountRelease?: AmountRelease;
}

export interface AmountRelease {
  by: string;
  why: string;
  /** The second approver, required from TWO_PERSON_RELEASE_MIN up (D37). */
  secondBy?: string;
}

/** From this amount up, releasing an unusual amount needs two different approver names (D37). */
export const TWO_PERSON_RELEASE_MIN = 1_000_000_000n; // 1,000 USDC (6 decimals)

/** Approver names compare trimmed and case-insensitively: "carla" is not a second person. */
export function sameApprover(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

/** Does this release have every approval it needs for this amount? */
export function releaseComplete(amount: bigint, release: AmountRelease): boolean {
  if (amount < TWO_PERSON_RELEASE_MIN) return true;
  const second = release.secondBy?.trim() ?? '';
  return second !== '' && !sameApprover(release.by, second);
}

export interface PayoutResult {
  decision: PayoutDecision;
  /** The deciding reasons first. */
  reasons: PayoutReason[];
  payee: { id: string; name: string } | null;
  verifiedAddress: Address | null;
  verifiedAt: number | null;
  verificationMethod: VerificationMethod | null;
  /** The address a BLOCK's recovery action should pay instead, if any. */
  recoverTo: { payeeId: string; name: string; address: Address } | null;
}

export function payeeAsContact(p: Payee): Contact | null {
  if (!p.verified) return null;
  return {
    id: `payee:${p.id}`,
    name: p.name,
    address: p.verified.address,
    addedAt: p.verified.verifiedAt * 1000,
    addedVia: 'typed',
    verifiedOutOfBand: p.verified.method === 'signature',
  };
}

export function findPayee(payees: readonly Payee[], row: PayoutRow): Payee | null {
  if (row.payeeId) return payees.find((p) => p.id === row.payeeId) ?? null;
  const name = row.name?.trim().toLowerCase();
  if (!name) return null;
  return payees.find((p) => p.name.trim().toLowerCase() === name) ?? null;
}

export function checkPayout(row: PayoutRow, ctx: PayoutContext): PayoutResult {
  const payee = findPayee(ctx.payees, row);
  const base: Omit<PayoutResult, 'decision' | 'reasons'> = {
    payee: payee ? { id: payee.id, name: payee.name } : null,
    verifiedAddress: payee?.verified?.address ?? null,
    verifiedAt: payee?.verified?.verifiedAt ?? null,
    verificationMethod: payee?.verified?.method ?? null,
    recoverTo: null,
  };

  if (row.amount <= 0n) {
    return {
      ...base,
      decision: 'BLOCK',
      reasons: [
        {
          code: 'INVALID_AMOUNT',
          severity: 'block',
          title: 'Not a valid amount',
          explanation: 'The amount must be more than 0 USDC.',
        },
      ],
    };
  }

  // 1. The engine, with every verified payee as a trust anchor.
  const contacts = ctx.payees.map(payeeAsContact).filter((c): c is Contact => c !== null);
  const engine = evaluateRisk({
    intent: {
      recipientInput: row.address,
      amount: row.amount,
      chainId: row.chainId ?? BASE_SEPOLIA_CHAIN_ID,
      tokenContract: row.tokenContract ?? CANONICAL_USDC.address,
    },
    userAddress: ctx.org.payerAddress,
    anchors: contacts.map((contact) => ({ kind: 'contact', address: contact.address, contact })),
    // Payee Check judges addresses against verified payees, not a wallet history.
    history: [],
    historyAvailable: true,
    names: buildNameBook(contacts),
    config: ctx.config,
  });
  const blocks = engine.reasons.filter((r) => r.severity === 'block');
  if (blocks.length > 0) {
    const lookalike = blocks.find((r) => r.evidence.kind === 'lookalike');
    const imitated =
      lookalike?.evidence.kind === 'lookalike'
        ? ctx.payees.find(
            (p) =>
              p.verified &&
              lookalike.evidence.kind === 'lookalike' &&
              sameAddress(p.verified.address, lookalike.evidence.anchor.address),
          )
        : undefined;
    return {
      ...base,
      decision: 'BLOCK',
      reasons: blocks.map((r) => ({
        ...r,
        severity: 'block' as const,
        explanation: forBusiness(r.explanation),
      })),
      recoverTo: imitated?.verified
        ? { payeeId: imitated.id, name: imitated.name, address: imitated.verified.address }
        : null,
    };
  }
  // The engine has already blocked anything that doesn't parse.
  const parsed = parseAddress(row.address);
  const address = parsed.ok ? parsed.address : null;

  // 2. Who is this payee, and have they verified this exact address?
  if (!payee) {
    return hold(base, {
      code: 'PAYEE_UNKNOWN',
      title: 'No verified payee by this name',
      explanation: `SafeSend has no payee called "${(row.name ?? row.payeeId ?? '').trim()}". Add them and ask them to verify their wallet before paying.`,
    });
  }
  // The payee said an address change "wasn't me" (D35): nothing is paid until the payer
  // confirms with them and unfreezes. Not releasable like the amount HOLD.
  if (payee.frozen) {
    return hold(base, {
      code: 'PAYEE_FROZEN',
      title: `${payee.name} reported a change they didn't make`,
      explanation: `${payee.name} answered "this wasn't me" to an address-change alert, so their payouts are frozen. Call them on a number you already have, then unfreeze them on the Payees page.`,
    });
  }
  if (!payee.verified) {
    return hold(base, {
      code: 'PAYEE_UNVERIFIED',
      title: `${payee.name} hasn't verified a wallet yet`,
      explanation: `Send ${payee.name} their verification link. Pay them once they have signed from their wallet.`,
    });
  }
  if (!address || !sameAddress(address, payee.verified.address)) {
    const pending =
      address && payee.pendingChange && sameAddress(address, payee.pendingChange.newAddress);
    return hold(base, {
      code: 'ADDRESS_NOT_VERIFIED',
      title: `This isn't the address ${payee.name} verified`,
      explanation: pending
        ? `${payee.name} approved moving to this address from their verified wallet, but the new wallet hasn't signed yet. Payments go to it once it does.`
        : `An email can't change this. Ask ${payee.name} to approve the change from their verified wallet.`,
    });
  }

  // 2b. Cooling-off (D32): a REPLACED address waits before it can be paid, even
  // though both keys (or a manual check) approved it. Not releasable: the wait
  // is what gives the real payee time to notice a change they didn't make.
  const coolingEnds = coolingOffEndsAt(payee);
  if (coolingEnds !== null && ctx.now < coolingEnds) {
    const hoursLeft = Math.ceil((coolingEnds - ctx.now) / 3600);
    const how =
      payee.verified.method === 'manual'
        ? 'after a manual re-verification'
        : 'with signatures from the old and new wallets';
    return hold(base, {
      code: 'ADDRESS_COOLING_OFF',
      title: `${payee.name}'s address changed recently`,
      explanation: `This address replaced ${payee.name}'s previous one ${how}. New addresses can be paid ${ADDRESS_CHANGE_COOLING_OFF_SECONDS / 3600} hours after a change, so the real ${payee.name} has time to report a change they didn't make. Payable from ${utcStamp(coolingEnds)} (in about ${hoursLeft} ${hoursLeft === 1 ? 'hour' : 'hours'}).`,
    });
  }

  // 3. Unusual amount for THIS payee only (D25). Businesses pay suppliers of very
  // different sizes, so the org-wide median is not a baseline: with fewer than
  // `amountRecipientMinSends` payouts to this payee there is no amount signal.
  const toPayee = ctx.history.filter((h) => h.payeeId === payee.id).map((h) => h.amount);
  const baseline = amountBaseline(toPayee, [], ctx.config);
  const reasons: PayoutReason[] = [];
  if (toPayee.length === 0) {
    reasons.push({
      code: 'FIRST_PAYOUT',
      severity: 'info',
      title: `First payout to ${payee.name}`,
      explanation: `There is no payment history with ${payee.name} yet, so SafeSend can't compare the amount. Check it against the invoice.`,
    });
  }
  if (baseline && exceedsBaseline(row.amount, baseline.reference, ctx.config)) {
    const usual = `${formatUsdc(baseline.reference)} USDC (${payee.name}'s usual payment)`;
    if (!ctx.amountRelease) {
      return hold(base, {
        code: 'AMOUNT_UNUSUAL',
        title: `Much larger than usual for ${payee.name}`,
        explanation: `This is more than ${ctx.config.amountAnomalyMultiplier} times ${usual}. An approver can release it with a note saying who approved it and why.`,
      });
    }
    if (!releaseComplete(row.amount, ctx.amountRelease)) {
      return hold(base, {
        code: 'AMOUNT_NEEDS_SECOND_APPROVER',
        title: `Approved by ${ctx.amountRelease.by}, needs a second approver`,
        explanation: `Releasing ${formatUsdc(TWO_PERSON_RELEASE_MIN)} USDC or more needs a second approver whose name differs from ${ctx.amountRelease.by}. Two different names, both logged. This demo doesn't check who typed them.`,
      });
    }
    const who = ctx.amountRelease.secondBy?.trim()
      ? `${ctx.amountRelease.by} and ${ctx.amountRelease.secondBy.trim()}`
      : ctx.amountRelease.by;
    reasons.push({
      code: 'AMOUNT_RELEASED',
      severity: 'info',
      title: `Unusual amount, released by ${who}`,
      explanation: `More than ${ctx.config.amountAnomalyMultiplier} times ${usual}. Released: ${ctx.amountRelease.why}`,
    });
  }

  const how =
    payee.verified.method === 'signature'
      ? 'signed from that wallet'
      : payee.verified.method === 'manual'
        ? 'confirmed manually by the payer (weaker than a signature)'
        : 'seeded demo data, no signature';
  return {
    ...base,
    decision: 'ALLOW',
    reasons: [
      {
        code: 'VERIFIED_MATCH',
        severity: 'info',
        title: `Matches the address ${payee.name} verified`,
        explanation: `Exact match with the verified address (${how}).`,
      },
      ...reasons,
    ],
  };
}

function hold(
  base: Omit<PayoutResult, 'decision' | 'reasons'>,
  reason: Omit<PayoutReason, 'severity'>,
): PayoutResult {
  return { ...base, decision: 'HOLD', reasons: [{ ...reason, severity: 'hold' }] };
}

/**
 * The engine's consumer advice ("add it as a contact") is the wrong path for a
 * business: there, a genuine new address goes through the two-key change (D26).
 */
function forBusiness(explanation: string): string {
  return explanation.replace(
    /confirm it with them by phone and add it as a contact\.$/,
    'ask them to approve the change from their verified wallet.',
  );
}
