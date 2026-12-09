'use client';

import { useCallback } from 'react';
import { DEFAULT_DEMO_BATCH_TOTAL_USDC, demoBatchCsv, demoScale } from '@/fixtures/payeeDemo';
import { requestJson } from '@/lib/request';

export interface SampleBatch {
  csv: string;
  /** The scale of the rows and of the history they are compared with (D42). */
  scale: number;
}

/**
 * The sample batch, scaled server-side to what the payer can pay (D42). It is
 * synthetic, so if the server can't be reached the same rows come from the
 * app itself, at the default scale.
 */
export function useSampleBatch() {
  return useCallback(async (): Promise<SampleBatch> => {
    const r = await requestJson<{ csv: string; capUsdc: number }>(
      '/api/payee/sample-batch',
      { cache: 'no-store' },
      { timeoutMs: 3_000 },
    );
    if (r.ok) return { csv: r.value.csv, scale: demoScale(r.value.capUsdc) };
    const scale = demoScale(DEFAULT_DEMO_BATCH_TOTAL_USDC);
    return { csv: demoBatchCsv(scale), scale };
  }, []);
}
