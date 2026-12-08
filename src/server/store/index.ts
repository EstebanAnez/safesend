import { Redis } from '@upstash/redis';
import { demoSeed } from '../payer';
import { MemoryPayeeStore } from './memory';
import type { PayeeStore } from './types';
import { UpstashPayeeStore } from './upstash';
import type { RedisLike } from './upstash';

/**
 * Which store this process uses (D31):
 * - Upstash Redis only on Vercel Production with KV_REST_API_URL and
 *   KV_REST_API_TOKEN set (the names Vercel's Upstash integration creates).
 * - In-memory everywhere else (local dev, tests, previews), even if a preview
 *   happens to see the KV variables, so test data never touches the stage demo.
 * Never log the URL or the token.
 */
export type StoreKind = 'upstash' | 'memory';

export function storeKind(
  env: Readonly<Record<string, string | undefined>> = process.env,
): StoreKind {
  const production = env.VERCEL_ENV === 'production';
  return production && env.KV_REST_API_URL && env.KV_REST_API_TOKEN ? 'upstash' : 'memory';
}

function upstashClient(env: NodeJS.ProcessEnv): RedisLike {
  const r = new Redis({
    url: env.KV_REST_API_URL ?? '',
    token: env.KV_REST_API_TOKEN ?? '',
    automaticDeserialization: false,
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
    hgetall: (key) => r.hgetall<Record<string, string>>(key),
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

const g = globalThis as typeof globalThis & { __safesendPayeeStore?: Promise<PayeeStore> };

export function getPayeeStore(): Promise<PayeeStore> {
  g.__safesendPayeeStore ??= (async () => {
    if (storeKind() === 'upstash') {
      const store = new UpstashPayeeStore(upstashClient(process.env));
      // First use of an empty database: seed the demo org. A live demo is never wiped here.
      const seed = demoSeed();
      if (!(await store.getOrg(seed.org.id))) await store.reset(seed);
      return store;
    }
    const store = new MemoryPayeeStore();
    await store.reset(demoSeed());
    return store;
  })();
  return g.__safesendPayeeStore;
}
