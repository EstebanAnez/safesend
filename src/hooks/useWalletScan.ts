'use client';

import { useCallback, useRef, useState } from 'react';
import type { AsyncState } from '@/domain/types';
import type { WalletScanJson } from '@/risk/scan';

/** Scans one wallet on demand (D33). A newer scan replaces an older one still in flight. */
export function useWalletScan() {
  const [state, setState] = useState<AsyncState<WalletScanJson>>({ status: 'idle' });
  const latest = useRef(0);
  const scan = useCallback(async (address: string) => {
    const id = ++latest.current;
    setState({ status: 'loading' });
    try {
      const res = await fetch(`/api/scan?address=${encodeURIComponent(address)}`, {
        cache: 'no-store',
      });
      const body = (await res.json().catch(() => ({}))) as WalletScanJson & { error?: string };
      if (!res.ok) throw new Error(body.error ?? `The scan failed (HTTP ${res.status}).`);
      if (id === latest.current) setState({ status: 'success', data: body });
    } catch (e: unknown) {
      if (id === latest.current) {
        setState({ status: 'error', error: e instanceof Error ? e : new Error(String(e)) });
      }
    }
  }, []);
  return { state, scan };
}
