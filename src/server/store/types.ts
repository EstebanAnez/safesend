import type { AuditEvent, Invite, Org, Payee } from '@/payee/types';

/** What a demo reset restores: the org, its payees, and past payouts (for the amount rule). */
export interface DemoSeed {
  org: Org;
  payees: readonly Payee[];
  payouts?: readonly { payeeId: string; amount: bigint }[];
}

/**
 * Where Payee Check keeps its state. In-memory for tests, dev and previews;
 * Upstash Redis in production (D25). Server-only: components never import it.
 */
export interface PayeeStore {
  getOrg(orgId: string): Promise<Org | null>;
  listPayees(orgId: string): Promise<Payee[]>;
  getPayee(orgId: string, payeeId: string): Promise<Payee | null>;
  savePayee(payee: Payee): Promise<void>;

  saveInvite(invite: Invite): Promise<void>;
  getInvite(token: string): Promise<Invite | null>;
  /**
   * Atomically mark an invite used. Returns false if it was already used, so
   * two concurrent submissions of the same signature can't both succeed.
   */
  consumeInvite(token: string, usedAt: number): Promise<boolean>;

  /** Append-only. */
  appendAudit(event: AuditEvent): Promise<void>;
  /** Oldest first. */
  listAudit(orgId: string): Promise<AuditEvent[]>;

  /** Payouts actually executed, for the amount rule (D11). */
  recordPayout(orgId: string, payout: { payeeId: string; amount: bigint }): Promise<void>;
  listPayouts(orgId: string): Promise<{ payeeId: string; amount: bigint }[]>;

  /**
   * Atomically claim a transaction hash so its payouts are recorded once.
   * Returns false if it was already claimed. Claims survive a demo reset: a
   * transaction pays once, whatever the demo state.
   */
  claimTransaction(txHash: string): Promise<boolean>;

  /**
   * Atomically claim the right to answer a "Was this you?" alert (D35), so a
   * token is answered once even if "me" and "not me" arrive together. Returns
   * false if it was already claimed. Tokens are random and single-use, so the
   * claims don't need a reset.
   */
  claimAlertAnswer(token: string): Promise<boolean>;

  /** Wipe the org back to its fixtures (the demo reset). */
  reset(seed: DemoSeed): Promise<void>;
}
