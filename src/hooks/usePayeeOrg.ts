'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { AsyncState } from '@/domain/types';
import type { OrgState } from '@/payee/views';

/** Polling stops after this long, so a forgotten open tab can't use up the store's quota (D31). */
export const MAX_WATCH_MS = 10 * 60 * 1000;

/**
 * The demo org's payees. Polls only while `watch` is true AND the tab is
 * visible (never in a background tab), and for at most `maxMs`; the caller
 * sets `watch` false once what it's waiting for has happened. After the cap,
 * `timedOut` is true until `resume()`.
 */
export function usePayeeOrg({
  watch,
  intervalMs = 1500,
  maxMs = MAX_WATCH_MS,
}: {
  watch: boolean;
  intervalMs?: number;
  maxMs?: number;
}) {
  const [state, setState] = useState<AsyncState<OrgState>>({ status: 'loading' });
  const [timedOut, setTimedOut] = useState(false);
  const [round, setRound] = useState(0);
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
    setTimedOut(false);
    const startedAt = Date.now();
    let timer: ReturnType<typeof setInterval> | null = null;
    const tick = () => {
      if (Date.now() - startedAt > maxMs) {
        stop();
        setTimedOut(true);
        document.removeEventListener('visibilitychange', onVisibility);
        return;
      }
      void refresh();
    };
    const start = () => {
      if (timer === null && document.visibilityState === 'visible') {
        tick();
        timer = setInterval(tick, intervalMs);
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
  }, [watch, intervalMs, maxMs, refresh, round]);

  /** Start a fresh polling window after a timeout. */
  const resume = useCallback(() => setRound((n) => n + 1), []);

  return { state, refresh, timedOut, resume };
}
