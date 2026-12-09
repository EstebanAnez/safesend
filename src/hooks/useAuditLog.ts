'use client';

import { useCallback, useEffect, useState } from 'react';
import type { AsyncState } from '@/domain/types';
import { requestJson } from '@/lib/request';
import type { AuditEvent } from '@/payee/types';

/** The org's audit log, newest first. Loaded once; refreshed on demand. */
export function useAuditLog() {
  const [state, setState] = useState<AsyncState<AuditEvent[]>>({ status: 'loading' });
  const refresh = useCallback(async () => {
    // Keep a log that already loaded on screen while a newer one is fetched.
    setState((prev) => (prev.status === 'success' ? prev : { status: 'loading' }));
    const r = await requestJson<{ events: AuditEvent[] }>('/api/payee/audit', {
      cache: 'no-store',
    });
    setState(
      r.ok
        ? { status: 'success', data: r.value.events }
        : { status: 'error', error: new Error(r.message) },
    );
  }, []);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  return { state, refresh };
}
