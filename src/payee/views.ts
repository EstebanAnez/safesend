import type { Address, Hex } from 'viem';
import type { CharacterComparison } from '@/risk/types';
import { coolingOffEndsAt } from './continuity';
import { easscanUrl } from './attestation';
import type { PayoutDecision, PayoutReason, PayoutResult } from './payout';
import type { Invite, Org, Payee, VerificationMethod } from './types';

/** Shapes the Payee Check API returns (pure, shared by server and browser). */

/** What the dashboard shows. Signatures and notes stay server-side. */
export interface PayeeView {
  id: string;
  name: string;
  status: 'unverified' | 'verified' | 'change-pending';
  verifiedAddress: Address | null;
  verifiedAt: number | null;
  method: VerificationMethod | null;
  pendingAddress: Address | null;
  expectedAddress: Address | null;
  /** Unix seconds: when a replaced address can first be paid (D32), or null. */
  coolingOffUntil: number | null;
  /** The payee answered "this wasn't me" to an address-change alert (D35). */
  frozen: boolean;
  /** "Was this you?" alerts not yet answered. Tokens stay out of this public view. */
  alertsWaiting: number;
  /** The onchain stamp of this verification, if published (D34). */
  attestation: { uid: Hex; url: string } | null;
  /** Stamps of addresses this payee no longer uses, still valid onchain until revoked. */
  staleAttestations: { uid: Hex; address: Address; url: string }[];
}

export interface OrgState {
  /** payerAddress: the wallet payouts must be sent from (public). */
  org: { id: string; name: string; payerAddress: Address };
  payees: PayeeView[];
}

export function payeeView(p: Payee): PayeeView {
  return {
    id: p.id,
    name: p.name,
    status: !p.verified ? 'unverified' : p.pendingChange ? 'change-pending' : 'verified',
    verifiedAddress: p.verified?.address ?? null,
    verifiedAt: p.verified?.verifiedAt ?? null,
    method: p.verified?.method ?? null,
    pendingAddress: p.pendingChange?.newAddress ?? null,
    expectedAddress: p.expectedAddress ?? null,
    coolingOffUntil: coolingOffEndsAt(p),
    frozen: Boolean(p.frozen),
    alertsWaiting: (p.alerts ?? []).filter((a) => a.response === null).length,
    attestation: p.verified?.attestation
      ? { uid: p.verified.attestation.uid, url: easscanUrl(p.verified.attestation.uid) }
      : null,
    staleAttestations: (p.staleAttestations ?? []).map((s) => ({
      uid: s.uid,
      address: s.address,
      url: easscanUrl(s.uid),
    })),
  };
}

/** What the vendor's phone needs to build and sign the message. */
export interface InviteView {
  token: string;
  state: 'open' | 'used' | 'expired';
  org: Org;
  payee: { id: string; name: string };
  invite: Pick<
    Invite,
    'nonce' | 'issuedAt' | 'expiresAt' | 'purpose' | 'expectedAddress' | 'completesChange'
  >;
}

/** What the payee's phone needs to approve a change from their CURRENT wallet (D26). */
export interface ChangeInviteView {
  token: string;
  state: 'open' | 'used' | 'expired';
  org: Pick<Org, 'id' | 'name'>;
  payee: { id: string; name: string; currentAddress: Address };
  invite: Pick<Invite, 'nonce' | 'issuedAt' | 'expiresAt'>;
}

/** After the old key approved: the link the NEW wallet uses to finish the change. */
export interface ChangeApproved {
  payee: PayeeView;
  completionToken: string;
}

/** A payout check result as the API returns it (D29). */
export interface ReasonJson {
  code: string;
  severity: PayoutReason['severity'];
  title: string;
  explanation: string;
  /** Lookalike BLOCKs: the character comparison and who is imitated. */
  comparison?: CharacterComparison;
  imitatedName?: string;
}

export interface CheckResultJson {
  decision: PayoutDecision;
  reasons: ReasonJson[];
  payee: { id: string; name: string } | null;
  verifiedAddress: Address | null;
  verifiedAt: number | null;
  verificationMethod: VerificationMethod | null;
  recoverTo: { payeeId: string; name: string; address: Address } | null;
}

/** A policy result as JSON-safe data: only the comparison the UI needs. */
export function payoutResultJson(result: PayoutResult): CheckResultJson {
  return {
    decision: result.decision,
    reasons: result.reasons.map((r) => {
      const base: ReasonJson = {
        code: String(r.code),
        severity: r.severity,
        title: r.title,
        explanation: r.explanation,
      };
      if (r.evidence?.kind === 'lookalike') {
        base.comparison = r.evidence.comparison;
        if (r.evidence.anchor.kind === 'contact')
          base.imitatedName = r.evidence.anchor.contact.name;
      }
      return base;
    }),
    payee: result.payee,
    verifiedAddress: result.verifiedAddress,
    verifiedAt: result.verifiedAt,
    verificationMethod: result.verificationMethod,
    recoverTo: result.recoverTo,
  };
}

/** What the server found when it read an executed payout transaction (D31). */
export interface ExecutionJson {
  /**
   * recorded: read and recorded now. already-recorded: this transaction was
   * recorded before (rows still say what it paid). pending: not mined yet.
   * reverted: mined but failed, nothing paid. unavailable: the chain could not be read.
   */
  status: 'recorded' | 'already-recorded' | 'pending' | 'reverted' | 'unavailable';
  txHash: string;
  /** Block explorer page for the transaction. */
  link: string;
  rows: { key: string; paid: boolean }[];
}
