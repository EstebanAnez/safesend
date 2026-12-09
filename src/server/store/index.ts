import { demoSeed } from '../payer';
import { MemoryPayeeStore } from './memory';
import type { PayeeStore } from './types';
import { UpstashPayeeStore } from './upstash';
import { upstashClient } from './upstashClient';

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

const g = globalThis as typeof globalThis & { __safesendPayeeStore?: Promise<PayeeStore> };

export function getPayeeStore(): Promise<PayeeStore> {
  g.__safesendPayeeStore ??= (async () => {
    if (storeKind() === 'upstash') {
      const store = new UpstashPayeeStore(
        upstashClient({
          url: process.env.KV_REST_API_URL ?? '',
          token: process.env.KV_REST_API_TOKEN ?? '',
        }),
      );
      // First use of an empty database: seed the demo org. A live demo is never wiped here.
      const seed = demoSeed();
      if (!(await store.getOrg(seed.org.id))) await store.reset(seed);
      return store;
    }
    const store = new MemoryPayeeStore();
    await store.reset(demoSeed());
    return store;
  })();
  // Don't remember a failure: one bad cold start must not break this instance for good.
  const opening = g.__safesendPayeeStore;
  opening.catch(() => {
    if (g.__safesendPayeeStore === opening) delete g.__safesendPayeeStore;
  });
  return opening;
}
