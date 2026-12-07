import { DEMO_SEED } from '@/fixtures/payeeDemo';
import { MemoryPayeeStore } from './memory';
import type { PayeeStore } from './types';

/**
 * The process-wide store. In-memory for now (dev, tests, previews); production
 * switches to Upstash Redis in a later slice (D25). Kept on globalThis so
 * Next's dev hot reload doesn't wipe it between requests.
 */
const g = globalThis as typeof globalThis & { __safesendPayeeStore?: Promise<PayeeStore> };

export function getPayeeStore(): Promise<PayeeStore> {
  g.__safesendPayeeStore ??= (async () => {
    const store = new MemoryPayeeStore();
    await store.reset(DEMO_SEED);
    return store;
  })();
  return g.__safesendPayeeStore;
}
