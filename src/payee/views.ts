import type { Address } from 'viem';
import type { CharacterComparison } from '@/risk/types';
import type { PayoutDecision, PayoutReason } from './payout';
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
}

export interface OrgState {
  org: { id: string; name: string };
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
