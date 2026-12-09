import { zeroAddress } from 'viem';
import type { Address, Hex } from 'viem';
import { CANONICAL_USDC } from '@/config/chain';
import { parseAddress, sameAddress } from '@/risk/address';
import { compareAddresses, isLookalike } from '@/risk/compare';
import type { CharacterComparison, RiskConfig } from '@/risk/types';
import type { Invite, Org, Payee } from './types';

/**
 * Verification and key continuity (docs/DECISIONS.md D25, D26). Pure rules:
 * `check*` decides whether a request may proceed (before the signature is
 * checked); `apply*` returns the payee after it succeeded. The server verifies
 * signatures and consumes the invite atomically in between.
 *
 * The core rule: a verified payee's address only changes when the CURRENT
 * verified key approves the new address AND the new key verifies too. An email
 * can say "we changed our wallet"; it can't produce either signature.
 */

export const VERIFY_INVITE_TTL_SECONDS = 7 * 24 * 60 * 60;
export const CHANGE_INVITE_TTL_SECONDS = 24 * 60 * 60;
/** A manual re-verification note must say how and when the payer confirmed it. */
export const MANUAL_NOTE_MIN_LENGTH = 15;
/**
 * Cooling-off period (D32): after a payee's verified address is replaced, the
 * new address is held for this long before it can be paid. Banks do the same
 * for a newly added payee. It gives the real payee time to notice a change
 * they didn't make (a stolen phone, a manual re-verification talked into by a
 * fraudster) before money moves.
 */
export const ADDRESS_CHANGE_COOLING_OFF_SECONDS = 48 * 60 * 60;

/** When a replaced address can first be paid, or null if no cooling-off applies. */
export function coolingOffEndsAt(payee: Payee): number | null {
  const v = payee.verified;
  if (!v?.previousAddress) return null;
  return v.verifiedAt + ADDRESS_CHANGE_COOLING_OFF_SECONDS;
}

/** The address this payee had before, if the verification replaces a different one. */
function replacedAddress(payee: Payee, next: Address): Address | undefined {
  const current = payee.verified?.address;
  return current && !sameAddress(current, next) ? current : undefined;
}

export type InviteProblem = 'not-found' | 'used' | 'expired' | 'wrong-purpose' | 'wrong-payee';

export type ContinuityError =
  | { code: 'invite'; problem: InviteProblem }
  | { code: 'invalid-address' }
  | { code: 'zero-address' }
  | { code: 'token-contract' }
  | { code: 'payer-address' }
  /** The invite names the address that must sign, and this isn't it. */
  | { code: 'not-expected-address'; expected: Address }
  /** Already verified for a different payee of this org. */
  | { code: 'belongs-to-other-payee'; other: { id: string; name: string } }
  /** Looks like another verified payee's address (the shipped lookalike rule). */
  | {
      code: 'lookalike-of-other-payee';
      other: { id: string; name: string; address: Address };
      comparison: CharacterComparison;
    }
  | { code: 'not-verified' }
  /** The change must be approved from the address currently verified. */
  | { code: 'not-current-key'; current: Address }
  | { code: 'same-address' }
  | { code: 'no-pending-change' }
  | { code: 'note-too-short' }
  | { code: 'missing-approver' };

export type Checked<T> = { ok: true; value: T } | { ok: false; error: ContinuityError };

export function checkInvite(
  invite: Invite | null,
  expect: { purpose: Invite['purpose']; payeeId?: string },
  now: number,
): InviteProblem | null {
  if (!invite) return 'not-found';
  if (invite.usedAt !== null) return 'used';
  if (now >= invite.expiresAt) return 'expired';
  if (invite.purpose !== expect.purpose) return 'wrong-purpose';
  if (expect.payeeId !== undefined && invite.payeeId !== expect.payeeId) return 'wrong-payee';
  return null;
}

interface AddressContext {
  org: Org;
  /** Every payee of the org, including this one. */
  payees: readonly Payee[];
  payeeId: string;
  config: Pick<RiskConfig, 'lookalike'>;
}

/**
 * Structural checks plus "does this collide with another verified payee".
 * A lookalike of another payee's verified address is refused outright: if a
 * leaked invite let an attacker verify a lookalike, payouts to it would
 * otherwise look like an exact match.
 */
function checkCandidateAddress(raw: string, ctx: AddressContext): Checked<Address> {
  const parsed = parseAddress(raw);
  if (!parsed.ok) return { ok: false, error: { code: 'invalid-address' } };
  const address = parsed.address;
  if (sameAddress(address, zeroAddress)) return { ok: false, error: { code: 'zero-address' } };
  if (sameAddress(address, CANONICAL_USDC.address)) {
    return { ok: false, error: { code: 'token-contract' } };
  }
  if (sameAddress(address, ctx.org.payerAddress)) {
    return { ok: false, error: { code: 'payer-address' } };
  }
  for (const other of ctx.payees) {
    if (other.id === ctx.payeeId || !other.verified) continue;
    const theirs = other.verified.address;
    if (sameAddress(address, theirs)) {
      return {
        ok: false,
        error: { code: 'belongs-to-other-payee', other: { id: other.id, name: other.name } },
      };
    }
    const comparison = compareAddresses(address, theirs);
    if (isLookalike(comparison, ctx.config.lookalike)) {
      return {
        ok: false,
        error: {
          code: 'lookalike-of-other-payee',
          other: { id: other.id, name: other.name, address: theirs },
          comparison,
        },
      };
    }
  }
  return { ok: true, value: address };
}

// --- First verification, or the new key's half of a change -------------------

export function checkVerification(
  params: AddressContext & { payee: Payee; invite: Invite | null; wallet: string; now: number },
): Checked<Address> {
  const { payee, invite, now } = params;
  const problem = checkInvite(invite, { purpose: 'verify', payeeId: payee.id }, now);
  if (problem || !invite)
    return { ok: false, error: { code: 'invite', problem: problem ?? 'not-found' } };

  const candidate = checkCandidateAddress(params.wallet, params);
  if (!candidate.ok) return candidate;
  const wallet = candidate.value;

  if (invite.completesChange) {
    const pending = payee.pendingChange;
    if (!pending) return { ok: false, error: { code: 'no-pending-change' } };
    if (!sameAddress(wallet, pending.newAddress)) {
      return { ok: false, error: { code: 'not-expected-address', expected: pending.newAddress } };
    }
  }
  // An invite-level address wins; otherwise the payer's expected address applies to the
  // first verification only (a change is governed by the old key's approval instead).
  const expected = invite.expectedAddress ?? (payee.verified ? undefined : payee.expectedAddress);
  if (expected && !sameAddress(wallet, expected)) {
    return { ok: false, error: { code: 'not-expected-address', expected } };
  }
  return { ok: true, value: wallet };
}

export function applyVerification(
  payee: Payee,
  invite: Invite,
  wallet: Address,
  signature: Hex,
  now: number,
): Payee {
  const previousAddress = replacedAddress(payee, wallet);
  return {
    ...payee,
    verified: {
      address: wallet,
      verifiedAt: now,
      method: 'signature',
      signature,
      ...(previousAddress ? { previousAddress } : {}),
    },
    pendingChange: invite.completesChange ? null : payee.pendingChange,
  };
}

// --- The current key approves a move (first half of a change) -----------------

export function checkChangeApproval(
  params: AddressContext & {
    payee: Payee;
    invite: Invite | null;
    /** The wallet that signed the approval: must be the currently verified one. */
    currentWallet: string;
    newAddress: string;
    now: number;
  },
): Checked<{ currentWallet: Address; newAddress: Address }> {
  const { payee, invite, now } = params;
  if (!payee.verified) return { ok: false, error: { code: 'not-verified' } };
  const problem = checkInvite(invite, { purpose: 'change', payeeId: payee.id }, now);
  if (problem) return { ok: false, error: { code: 'invite', problem } };

  const signer = parseAddress(params.currentWallet);
  if (!signer.ok) return { ok: false, error: { code: 'invalid-address' } };
  if (!sameAddress(signer.address, payee.verified.address)) {
    return { ok: false, error: { code: 'not-current-key', current: payee.verified.address } };
  }
  const next = checkCandidateAddress(params.newAddress, params);
  if (!next.ok) return next;
  if (sameAddress(next.value, payee.verified.address)) {
    return { ok: false, error: { code: 'same-address' } };
  }
  return { ok: true, value: { currentWallet: signer.address, newAddress: next.value } };
}

export function applyChangeApproval(
  payee: Payee,
  newAddress: Address,
  approvalSignature: Hex,
  completionToken: string,
  now: number,
): Payee {
  // The verified address does NOT change yet: payouts still go only to the old one.
  return {
    ...payee,
    pendingChange: { newAddress, requestedAt: now, approvalSignature, completionToken },
  };
}

// --- Lost key: manual re-verification (weaker, always logged) ------------------

export function checkManualReverification(
  params: AddressContext & { payee: Payee; newAddress: string; note: string; by: string },
): Checked<{ address: Address; note: string; by: string }> {
  const note = params.note.trim();
  const by = params.by.trim();
  if (by.length === 0) return { ok: false, error: { code: 'missing-approver' } };
  if (note.length < MANUAL_NOTE_MIN_LENGTH) return { ok: false, error: { code: 'note-too-short' } };
  const candidate = checkCandidateAddress(params.newAddress, params);
  if (!candidate.ok) return candidate;
  return { ok: true, value: { address: candidate.value, note, by } };
}

export function applyManualReverification(
  payee: Payee,
  address: Address,
  note: string,
  by: string,
  now: number,
): Payee {
  const previousAddress = replacedAddress(payee, address);
  return {
    ...payee,
    verified: {
      address,
      verifiedAt: now,
      method: 'manual',
      note,
      by,
      ...(previousAddress ? { previousAddress } : {}),
    },
    pendingChange: null,
  };
}

/** Plain-language text for each error, for the vendor and payer screens. */
export function continuityErrorText(error: ContinuityError): string {
  switch (error.code) {
    case 'invite':
      return {
        'not-found': 'This link is not valid. Ask the payer for a new one.',
        used: 'This link was already used. Ask the payer for a new one.',
        expired: 'This link has expired. Ask the payer for a new one.',
        'wrong-purpose': 'This link is for a different step. Ask the payer for a new one.',
        'wrong-payee': 'This link belongs to a different payee.',
      }[error.problem];
    case 'invalid-address':
      return 'That is not a valid address. Check it and try again.';
    case 'zero-address':
      return 'That is the zero address. Payments sent there are lost.';
    case 'token-contract':
      return 'That is the USDC token contract, not a wallet.';
    case 'payer-address':
      return 'That is the payer’s own wallet.';
    case 'not-expected-address':
      return 'This link is for a different wallet. Connect the wallet the payer expects.';
    case 'belongs-to-other-payee':
      return `This address is already verified for ${error.other.name}.`;
    case 'lookalike-of-other-payee':
      return `This address looks like the one ${error.other.name} verified, but it is not the same. SafeSend won’t verify it.`;
    case 'not-verified':
      return 'This payee has no verified address yet, so there is nothing to change. Verify it first.';
    case 'not-current-key':
      return 'The change must be approved from the wallet that is verified now.';
    case 'same-address':
      return 'That is already the verified address.';
    case 'no-pending-change':
      return 'There is no approved change waiting for this payee.';
    case 'note-too-short':
      return `Describe how you confirmed it, for example "called +1 555 0100 on Dec 9" (at least ${MANUAL_NOTE_MIN_LENGTH} characters).`;
    case 'missing-approver':
      return 'Say who confirmed it.';
  }
}
