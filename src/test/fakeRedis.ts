import type { RedisLike } from '@/server/store/upstash';

/** In-memory stand-in for the Redis commands UpstashPayeeStore uses (tests only). TTLs are ignored. */
export class FakeRedis implements RedisLike {
  private strings = new Map<string, string>();
  private hashes = new Map<string, Map<string, string>>();
  private lists = new Map<string, string[]>();
  private sets = new Map<string, Set<string>>();
  /** Commands issued, for checking request volume. */
  commands = 0;

  async get(key: string) {
    this.commands += 1;
    return this.strings.get(key) ?? null;
  }
  async set(key: string, value: string, opts?: { nx?: boolean; ex?: number }) {
    this.commands += 1;
    if (opts?.nx && this.strings.has(key)) return null;
    this.strings.set(key, value);
    return 'OK';
  }
  async del(...keys: string[]) {
    this.commands += 1;
    let n = 0;
    for (const key of keys) {
      for (const m of [this.strings, this.hashes, this.lists, this.sets]) if (m.delete(key)) n += 1;
    }
    return n;
  }
  async hset(key: string, values: Record<string, string>) {
    this.commands += 1;
    const h = this.hashes.get(key) ?? new Map<string, string>();
    for (const [f, v] of Object.entries(values)) h.set(f, v);
    this.hashes.set(key, h);
    return Object.keys(values).length;
  }
  async hget(key: string, field: string) {
    this.commands += 1;
    return this.hashes.get(key)?.get(field) ?? null;
  }
  async hgetall(key: string) {
    this.commands += 1;
    const h = this.hashes.get(key);
    return h && h.size > 0 ? Object.fromEntries(h) : null;
  }
  async rpush(key: string, ...values: string[]) {
    this.commands += 1;
    const l = this.lists.get(key) ?? [];
    l.push(...values);
    this.lists.set(key, l);
    return l.length;
  }
  async lrange(key: string, start: number, stop: number) {
    this.commands += 1;
    const l = this.lists.get(key) ?? [];
    const from = start < 0 ? Math.max(0, l.length + start) : start;
    const to = stop < 0 ? l.length + stop : stop;
    return l.slice(from, to + 1);
  }
  async ltrim(key: string, start: number, stop: number) {
    this.commands += 1;
    this.lists.set(key, await this.lrange(key, start, stop));
    this.commands -= 1; // the inner lrange is not a separate command
    return 'OK';
  }
  async sadd(key: string, ...members: string[]) {
    this.commands += 1;
    const s = this.sets.get(key) ?? new Set<string>();
    for (const m of members) s.add(m);
    this.sets.set(key, s);
    return members.length;
  }
  async smembers(key: string) {
    this.commands += 1;
    return [...(this.sets.get(key) ?? [])];
  }
}
