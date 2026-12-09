import type { AuditEvent, Invite, Org, Payee } from '@/payee/types';
import type { DemoSeed, PayeeStore } from './types';

/**
 * Upstash Redis store for production only (D25, D31): a phone and a projector
 * must see the same state, and serverless instances share no memory.
 *
 * Values are JSON strings (the client's automatic deserialization is off), so
 * the in-memory fake used in tests behaves exactly like the real client.
 * Replay protection: an invite is consumed with SET NX, so of two concurrent
 * submissions exactly one wins.
 *
 * Commands per dashboard poll: 2 (GET org, HGETALL payees).
 */

/** The only Redis commands this store uses. @upstash/redis satisfies it. */
export interface RedisLike {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, opts?: { nx?: boolean; ex?: number }): Promise<string | null>;
  del(...keys: string[]): Promise<number>;
  hset(key: string, values: Record<string, string>): Promise<number>;
  hget(key: string, field: string): Promise<string | null>;
  hgetall(key: string): Promise<Record<string, string> | null>;
  rpush(key: string, ...values: string[]): Promise<number>;
  lrange(key: string, start: number, stop: number): Promise<string[]>;
  ltrim(key: string, start: number, stop: number): Promise<string>;
  sadd(key: string, ...members: string[]): Promise<number>;
  smembers(key: string): Promise<string[]>;
}

/** Audit entries kept per org (newest win). */
export const AUDIT_CAP = 5000;
/** Invites live a day past their expiry, then Redis drops them. */
const INVITE_GRACE_SECONDS = 24 * 60 * 60;

const k = {
  org: (orgId: string) => `pc:${orgId}:org`,
  payees: (orgId: string) => `pc:${orgId}:payees`,
  audit: (orgId: string) => `pc:${orgId}:audit`,
  payouts: (orgId: string) => `pc:${orgId}:payouts`,
  tx: (txHash: string) => `pc:tx:${txHash.toLowerCase()}`,
  invites: (orgId: string) => `pc:${orgId}:invites`,
  invite: (token: string) => `pc:invite:${token}`,
  used: (token: string) => `pc:invite:${token}:used`,
  alertAnswer: (token: string) => `pc:alert:${token}:answered`,
};

const parse = <T>(raw: string | null): T | null => (raw === null ? null : (JSON.parse(raw) as T));

export class UpstashPayeeStore implements PayeeStore {
  constructor(private readonly redis: RedisLike) {}

  async getOrg(orgId: string) {
    return parse<Org>(await this.redis.get(k.org(orgId)));
  }

  async listPayees(orgId: string) {
    const all = (await this.redis.hgetall(k.payees(orgId))) ?? {};
    return Object.values(all).map((v) => JSON.parse(v) as Payee);
  }

  async getPayee(orgId: string, payeeId: string) {
    return parse<Payee>(await this.redis.hget(k.payees(orgId), payeeId));
  }

  async savePayee(payee: Payee) {
    await this.redis.hset(k.payees(payee.orgId), { [payee.id]: JSON.stringify(payee) });
  }

  async saveInvite(invite: Invite) {
    const ttl = Math.max(
      60,
      invite.expiresAt - Math.floor(Date.now() / 1000) + INVITE_GRACE_SECONDS,
    );
    await this.redis.set(k.invite(invite.token), JSON.stringify(invite), { ex: ttl });
    await this.redis.sadd(k.invites(invite.orgId), invite.token);
  }

  async getInvite(token: string) {
    const invite = parse<Invite>(await this.redis.get(k.invite(token)));
    if (!invite) return null;
    const used = await this.redis.get(k.used(token));
    return used === null ? invite : { ...invite, usedAt: Number(used) };
  }

  async consumeInvite(token: string, usedAt: number) {
    const invite = await this.getInvite(token);
    if (!invite || invite.usedAt !== null) return false;
    // Atomic: only the first SET NX succeeds.
    const won = await this.redis.set(k.used(token), String(usedAt), {
      nx: true,
      ex: Math.max(60, invite.expiresAt - usedAt + INVITE_GRACE_SECONDS),
    });
    return won === 'OK';
  }

  async appendAudit(event: AuditEvent) {
    await this.redis.rpush(k.audit(event.orgId), JSON.stringify(event));
    await this.redis.ltrim(k.audit(event.orgId), -AUDIT_CAP, -1);
  }

  async listAudit(orgId: string) {
    return (await this.redis.lrange(k.audit(orgId), 0, -1)).map((v) => JSON.parse(v) as AuditEvent);
  }

  async recordPayout(orgId: string, payout: { payeeId: string; amount: bigint }) {
    await this.redis.rpush(
      k.payouts(orgId),
      JSON.stringify({ payeeId: payout.payeeId, amount: payout.amount.toString() }),
    );
  }

  async listPayouts(orgId: string) {
    return (await this.redis.lrange(k.payouts(orgId), 0, -1)).map((v) => {
      const p = JSON.parse(v) as { payeeId: string; amount: string };
      return { payeeId: p.payeeId, amount: BigInt(p.amount) };
    });
  }

  async claimTransaction(txHash: string) {
    // Atomic, like invite consumption. Kept a year: long past any demo.
    const won = await this.redis.set(k.tx(txHash), '1', { nx: true, ex: 365 * 24 * 60 * 60 });
    return won === 'OK';
  }

  async claimAlertAnswer(token: string) {
    // Atomic, like claimTransaction. Kept past the alert's 7-day lifetime.
    const won = await this.redis.set(k.alertAnswer(token), '1', { nx: true, ex: 8 * 24 * 60 * 60 });
    return won === 'OK';
  }

  async reset(seed: DemoSeed) {
    const orgId = seed.org.id;
    const tokens = await this.redis.smembers(k.invites(orgId));
    await this.redis.del(
      k.org(orgId),
      k.payees(orgId),
      k.audit(orgId),
      k.payouts(orgId),
      k.invites(orgId),
      ...tokens.flatMap((t) => [k.invite(t), k.used(t)]),
    );
    await this.redis.set(k.org(orgId), JSON.stringify(seed.org));
    if (seed.payees.length > 0) {
      await this.redis.hset(
        k.payees(orgId),
        Object.fromEntries(seed.payees.map((p) => [p.id, JSON.stringify(p)])),
      );
    }
    if (seed.payouts?.length) {
      await this.redis.rpush(
        k.payouts(orgId),
        ...seed.payouts.map((p) =>
          JSON.stringify({ payeeId: p.payeeId, amount: p.amount.toString() }),
        ),
      );
    }
  }
}
