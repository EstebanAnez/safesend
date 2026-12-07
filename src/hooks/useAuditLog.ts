'use client';

import { useCallback, useEffect, useState } from 'react';
import type { AsyncState } from '@/domain/types';
import type { AuditEvent } from '@/payee/types';

/** The org's audit log, newest first. Loaded once; refreshed on demand. */
export function useAuditLog() {
  const [state, setState] = useState<AsyncState<AuditEvent[]>>({ status: 'loading' });
  const refresh = useCallback(async () => {
    try {
      const res = await fetch('/api/payee/audit', { cache: 'no-store' });
      if (!res.ok) throw new Error(`The audit log didn't load (HTTP ${res.status}).`);
      setState({
        status: 'success',
        data: ((await res.json()) as { events: AuditEvent[] }).events,
      });
    } catch (error: unknown) {
      setState({
        status: 'error',
        error: error instanceof Error ? error : new Error(String(error)),
      });
    }
  }, []);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  return { state, refresh };
}
