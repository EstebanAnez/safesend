import { Redis } from '@upstash/redis';
import type { RedisLike } from './upstash';

/**
 * Adapts @upstash/redis to RedisLike. Automatic deserialization is off, so
 * every command returns the raw REST value: in particular HGETALL comes back
 * as a flat [field, value, field, value, …] array, not an object. That
 * mismatch broke production once (D31); upstashClient.test.ts runs the real
 * client against a stubbed REST endpoint so it can't come back.
 * Never log the URL or the token.
 */
export function upstashClient(config: { url: string; token: string }): RedisLike {
  const r = new Redis({
    url: config.url,
    token: config.token,
    automaticDeserialization: false,
    // A database that doesn't answer should fail while someone is still watching: the
    // default (5 retries, no time limit) can outlast the browser's own patience.
    retry: { retries: 1, backoff: () => 200 },
    signal: () => AbortSignal.timeout(4_000),
  });
  return {
    get: (key) => r.get<string>(key),
    set: (key, value, opts) =>
      opts?.nx
        ? r.set(key, value, opts.ex ? { nx: true, ex: opts.ex } : { nx: true })
        : opts?.ex
          ? r.set(key, value, { ex: opts.ex })
          : r.set(key, value),
    del: (...keys) => r.del(...keys),
    hset: (key, values) => r.hset(key, values),
    hget: (key, field) => r.hget<string>(key, field),
    hgetall: async (key) => hashFromRaw(await r.hgetall<Record<string, string>>(key)),
    rpush: (key, ...values) => r.rpush(key, ...values),
    lrange: (key, start, stop) => r.lrange<string>(key, start, stop),
    ltrim: (key, start, stop) => r.ltrim(key, start, stop),
    sadd: (key, ...members) => {
      const [first, ...rest] = members;
      return first === undefined ? Promise.resolve(0) : r.sadd(key, first, ...rest);
    },
    smembers: (key) => r.smembers<string[]>(key),
  };
}

/** HGETALL's raw reply (a flat array) as a record; an object is passed through. */
export function hashFromRaw(raw: unknown): Record<string, string> | null {
  if (raw === null || raw === undefined) return null;
  if (Array.isArray(raw)) {
    if (raw.length === 0) return null;
    const out: Record<string, string> = {};
    for (let i = 0; i + 1 < raw.length; i += 2) out[String(raw[i])] = String(raw[i + 1]);
    return out;
  }
  if (typeof raw === 'object') return raw as Record<string, string>;
  return null;
}
