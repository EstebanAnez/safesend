import type { Address, Hex } from 'viem';

/**
 * Payee Check domain (docs/DECISIONS.md D25). Pure data: no I/O here.
 * Times are unix seconds unless a field says otherwise.
 */

export interface Org {
  id: string;
  name: string;
  /** The wallet payouts are sent from. Never a valid payout destination. */
  payerAddress: Address;
}

/**
 * How an address became verified:
 * - signature: the payee signed an EIP-712 message from this address (the strong path).
 * - manual: the payer re-verified it out of band after a lost key. Weaker; always shown as such.
 * - seeded: demo fixture data with no signature behind it. Labelled in the UI.
 */
export type VerificationMethod = 'signature' | 'manual' | 'seeded';

export interface VerifiedAddress {
  address: Address;
  verifiedAt: number;
  method: VerificationMethod;
  /** signature: the payee's signature over the verification message. */
  signature?: Hex;
  /** manual: the payer's out-of-band confirmation note ("called +1 … on Dec 9"). */
  note?: string;
  /** manual: who recorded it. */
  by?: string;
  /**
   * Set when this address REPLACED an earlier verified one (a completed
   * two-key change, or a manual re-verification after a lost key). Starts the
   * cooling-off period (D32). Absent for a payee's first verification.
   */
  previousAddress?: Address;
  /** Set once this verification is published onchain as an EAS attestation (D34). */
  attestation?: {
    uid: Hex;
    txHash: Hex;
    attestedAt: number;
  };
}

/** Approved by the CURRENT verified key; waiting for the new key to sign too. */
export interface PendingChange {
  newAddress: Address;
  requestedAt: number;
  /** Signature by the current verified address over the AddressChange message. */
  approvalSignature: Hex;
  /** The verify invite the new key must complete. */
  completionToken: string;
}

export interface Payee {
  id: string;
  orgId: string;
  /** Display only. A name never grants trust by itself (D14, D24). */
  name: string;
  /** Optional: if set, only this address can complete the first verification. */
  expectedAddress?: Address;
  verified: VerifiedAddress | null;
  pendingChange: PendingChange | null;
  /** "Was this you?" alerts sent to the payee's contact about address changes (D35). */
  alerts?: ChangeAlert[];
  /** Set when the payee answered "this wasn't me": every payout is HOLD until the payer clears it. */
  frozen?: { at: number; alertToken: string } | null;
  /**
   * Onchain stamps of addresses this payee no longer uses (D34). They still
   * say "verified" onchain until the payer revokes them.
   */
  staleAttestations?: { uid: Hex; address: Address; since: number }[];
  /**
   * Random 32 bytes, made by the server the first time this payee is published
   * onchain (D34) and never shown in any public view. It goes into `payeeRef`,
   * so the onchain reference can't be traced back to the payee's name.
   */
  attestationSalt?: Hex;
  createdAt: number;
}

/**
 * "Was this you?" (D35): sent to the payee's contact on file when their payout
 * address is about to change or was changed manually. The link lets the real
 * payee say it wasn't them, which freezes payouts. Possession of the token is
 * what lets someone answer, like an invite.
 */
export interface ChangeAlert {
  token: string;
  kind: 'change-approved' | 'manual-reverification';
  /** The verified address at the time (null if there was none). */
  fromAddress: Address | null;
  toAddress: Address;
  createdAt: number;
  expiresAt: number;
  response: { answer: 'me' | 'not-me'; at: number } | null;
}

/**
 * A one-time link. Possession of the token is what lets someone sign for this
 * payee, so links are sent to the payee directly; `expectedAddress` narrows it.
 */
export interface Invite {
  token: string;
  orgId: string;
  payeeId: string;
  /**
   * verify: first verification, or the new key's half of a change.
   * change: the current verified key approves a move to a new address.
   */
  purpose: 'verify' | 'change';
  /** bytes32, unique per invite: one signature per invite (replay protection). */
  nonce: Hex;
  issuedAt: number;
  expiresAt: number;
  usedAt: number | null;
  /** verify only: the address that must sign (set for the second half of a change). */
  expectedAddress?: Address;
  /** verify only: this verification completes a pending change. */
  completesChange?: boolean;
}

export type AuditKind =
  | 'payee-created'
  | 'invite-created'
  | 'payee-verified'
  | 'change-approved-by-old-key'
  | 'change-completed'
  | 'manual-reverification'
  | 'verification-rejected'
  | 'payout-decision'
  | 'payout-released'
  | 'payout-release-approved'
  | 'payout-executed'
  | 'change-alert-sent'
  | 'change-confirmed-by-payee'
  | 'change-reported-by-payee'
  | 'payee-unfrozen'
  | 'attestation-published'
  | 'attestation-revoked'
  | 'demo-reset';

/** Append-only. Never edited or deleted (except a demo reset, which is itself logged). */
export interface AuditEvent {
  id: string;
  orgId: string;
  /** Unix seconds. */
  at: number;
  kind: AuditKind;
  payeeId?: string;
  summary: string;
  /** Flat string fields so the log exports cleanly to CSV. */
  data: Readonly<Record<string, string>>;
  engineVersion: string;
}
