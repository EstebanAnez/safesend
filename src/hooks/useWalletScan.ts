'use client';

import { useCallback, useRef, useState } from 'react';
import type { AsyncState } from '@/domain/types';
import { requestJson } from '@/lib/request';
import type { WalletScanJson } from '@/risk/scan';

/** Scans one wallet on demand (D33). A newer scan replaces an older one still in flight. */
export function useWalletScan() {
  const [state, setState] = useState<AsyncState<WalletScanJson>>({ status: 'idle' });
  const latest = useRef(0);
  const scan = useCallback(async (address: string) => {
    const id = ++latest.current;
    setState({ status: 'loading' });
    // The server itself waits up to 15 seconds for the block explorer.
    const r = await requestJson<WalletScanJson>(
      `/api/scan?address=${encodeURIComponent(address)}`,
      { cache: 'no-store' },
      { timeoutMs: 30_000 },
    );
    if (id !== latest.current) return;
    setState(
      r.ok
        ? { status: 'success', data: r.value }
        : { status: 'error', error: new Error(r.message) },
    );
  }, []);
  return { state, scan };
}
