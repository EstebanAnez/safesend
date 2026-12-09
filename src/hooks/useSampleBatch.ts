'use client';

import { useCallback } from 'react';

/** Fetches the sample batch, scaled server-side to what the payer can pay (D42). */
export function useSampleBatch() {
  return useCallback(async (): Promise<
    { ok: true; csv: string } | { ok: false; message: string }
  > => {
    try {
      const res = await fetch('/api/payee/sample-batch', { cache: 'no-store' });
      if (!res.ok)
        return { ok: false, message: `The sample batch didn’t load (HTTP ${res.status}).` };
      const data = (await res.json()) as { csv?: unknown };
      return typeof data.csv === 'string'
        ? { ok: true, csv: data.csv }
        : { ok: false, message: 'The sample batch didn’t load.' };
    } catch {
      return { ok: false, message: 'Network error. Check the connection and try again.' };
    }
  }, []);
}
