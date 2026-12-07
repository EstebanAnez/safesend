'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { AsyncState } from '@/domain/types';
import type { OrgState } from '@/payee/views';

/**
 * The demo org's payees. Polls only while `watch` is true AND the tab is
 * visible (never in a background tab), so request volume stays small; the
 * caller sets `watch` false once what it's waiting for has happened.
 */
export function usePayeeOrg({ watch, intervalMs = 1500 }: { watch: boolean; intervalMs?: number }) {
  const [state, setState] = useState<AsyncState<OrgState>>({ status: 'loading' });
  const inFlight = useRef(false);

  const refresh = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      const res = await fetch('/api/payee/state', { cache: 'no-store' });
      if (!res.ok) throw new Error(`The payee list didn't load (HTTP ${res.status}).`);
      setState({ status: 'success', data: (await res.json()) as OrgState });
    } catch (error: unknown) {
      setState((prev) =>
        // Keep showing the last good list during a brief network blip.
        prev.status === 'success'
          ? prev
          : { status: 'error', error: error instanceof Error ? error : new Error(String(error)) },
      );
    } finally {
      inFlight.current = false;
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (!watch) return;
    let timer: ReturnType<typeof setInterval> | null = null;
    const start = () => {
      if (timer === null && document.visibilityState === 'visible') {
        void refresh();
        timer = setInterval(() => void refresh(), intervalMs);
      }
    };
    const stop = () => {
      if (timer !== null) clearInterval(timer);
      timer = null;
    };
    const onVisibility = () => (document.visibilityState === 'visible' ? start() : stop());
    start();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [watch, intervalMs, refresh]);

  return { state, refresh };
}
