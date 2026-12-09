import type { AuditEvent, Invite, Org, Payee } from '@/payee/types';
import type { DemoSeed, PayeeStore } from './types';

/** In-process store: tests, local dev and preview deployments. Not shared across instances. */
export class MemoryPayeeStore implements PayeeStore {
  private orgs = new Map<string, Org>();
  private payees = new Map<string, Payee>();
  private invites = new Map<string, Invite>();
  private audit = new Map<string, AuditEvent[]>();
  private payouts = new Map<string, { payeeId: string; amount: bigint }[]>();
  private claimedTx = new Set<string>();
  private claimedAlerts = new Set<string>();

  async getOrg(orgId: string) {
    return this.orgs.get(orgId) ?? null;
  }
  async listPayees(orgId: string) {
    return [...this.payees.values()]
      .filter((p) => p.orgId === orgId)
      .map((p) => structuredClone(p));
  }
  async getPayee(orgId: string, payeeId: string) {
    const p = this.payees.get(key(orgId, payeeId));
    return p ? structuredClone(p) : null;
  }
  async savePayee(payee: Payee) {
    this.payees.set(key(payee.orgId, payee.id), structuredClone(payee));
  }
  async saveInvite(invite: Invite) {
    this.invites.set(invite.token, structuredClone(invite));
  }
  async getInvite(token: string) {
    const i = this.invites.get(token);
    return i ? structuredClone(i) : null;
  }
  async consumeInvite(token: string, usedAt: number) {
    const i = this.invites.get(token);
    if (!i || i.usedAt !== null) return false;
    i.usedAt = usedAt;
    return true;
  }
  async appendAudit(event: AuditEvent) {
    const list = this.audit.get(event.orgId) ?? [];
    list.push(structuredClone(event));
    this.audit.set(event.orgId, list);
  }
  async listAudit(orgId: string) {
    return structuredClone(this.audit.get(orgId) ?? []);
  }
  async recordPayout(orgId: string, payout: { payeeId: string; amount: bigint }) {
    const list = this.payouts.get(orgId) ?? [];
    list.push({ ...payout });
    this.payouts.set(orgId, list);
  }
  async listPayouts(orgId: string) {
    return (this.payouts.get(orgId) ?? []).map((p) => ({ ...p }));
  }
  async claimTransaction(txHash: string) {
    const h = txHash.toLowerCase();
    if (this.claimedTx.has(h)) return false;
    this.claimedTx.add(h);
    return true;
  }
  async claimAlertAnswer(token: string) {
    if (this.claimedAlerts.has(token)) return false;
    this.claimedAlerts.add(token);
    return true;
  }
  async reset(seed: DemoSeed) {
    const orgId = seed.org.id;
    for (const [k, p] of this.payees) if (p.orgId === orgId) this.payees.delete(k);
    for (const [k, i] of this.invites) if (i.orgId === orgId) this.invites.delete(k);
    this.audit.delete(orgId);
    this.payouts.delete(orgId);
    this.orgs.set(orgId, structuredClone(seed.org));
    for (const p of seed.payees) await this.savePayee(p);
    if (seed.payouts?.length)
      this.payouts.set(
        orgId,
        seed.payouts.map((p) => ({ ...p })),
      );
  }
}

function key(orgId: string, payeeId: string) {
  return `${orgId}/${payeeId}`;
}
