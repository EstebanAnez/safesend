'use client';

import { useCallback, useEffect, useState } from 'react';

export type OfflineState =
  | { status: 'unsupported' }
  | { status: 'off' }
  | { status: 'saving' }
  | { status: 'ready'; files: number | null }
  | { status: 'failed' };

const CACHE = 'safesend-stage-v1';
const SAVE_TIMEOUT_MS = 60_000;

/** Saves the stage demo's pages on this device, only when asked (D45, public/sw.js). */
export function useOfflineReady() {
  const [state, setState] = useState<OfflineState>({ status: 'off' });

  useEffect(() => {
    if (!('serviceWorker' in navigator) || !('caches' in window)) {
      setState({ status: 'unsupported' });
      return;
    }
    void Promise.all([navigator.serviceWorker.getRegistration('/'), caches.has(CACHE)])
      .then(([registration, saved]) => {
        if (registration?.active && saved) setState({ status: 'ready', files: null });
      })
      .catch(() => undefined);
  }, []);

  const save = useCallback(async () => {
    setState({ status: 'saving' });
    try {
      await navigator.serviceWorker.register('/sw.js');
      const { active } = await navigator.serviceWorker.ready;
      if (!active) throw new Error('not active');
      const files = await askToSave(active);
      setState({ status: 'ready', files });
    } catch {
      setState({ status: 'failed' });
    }
  }, []);

  const turnOff = useCallback(async () => {
    try {
      const registration = await navigator.serviceWorker.getRegistration('/');
      await registration?.unregister();
      await caches.delete(CACHE);
      setState({ status: 'off' });
    } catch {
      setState({ status: 'failed' });
    }
  }, []);

  return { state, save, turnOff };
}

function askToSave(worker: ServiceWorker): Promise<number> {
  return new Promise((resolve, reject) => {
    const { port1, port2 } = new MessageChannel();
    const timer = setTimeout(() => reject(new Error('timed out')), SAVE_TIMEOUT_MS);
    port1.onmessage = (e: MessageEvent<{ ok: boolean; files?: number; message?: string }>) => {
      clearTimeout(timer);
      if (e.data.ok) resolve(e.data.files ?? 0);
      else reject(new Error(e.data.message));
    };
    worker.postMessage('save', [port2]);
  });
}
