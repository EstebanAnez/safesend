'use client';

import { useCallback, useEffect, useState } from 'react';
import type { AsyncState } from '@/domain/types';
import { requestJson } from '@/lib/request';

/** What the payee's alert page shows (mirrors the server's AlertView, D35). */
export interface AlertViewJson {
  token: string;
  state: 'open' | 'answered' | 'expired';
  org: { name: string };
  payee: { name: string };
  kind: 'change-approved' | 'manual-reverification';
  fromAddress: `0x${string}` | null;
  toAddress: `0x${string}`;
  createdAt: number;
  answer: 'me' | 'not-me' | null;
}

/** Load a "Was this you?" alert and send the payee's answer. */
export function useChangeAlert(token: string) {
  const [state, setState] = useState<AsyncState<AlertViewJson>>({ status: 'loading' });
  const [sending, setSending] = useState(false);
  const [answerError, setAnswerError] = useState<string | null>(null);
  const path = `/api/payee/alerts/${encodeURIComponent(token)}`;

  useEffect(() => {
    let cancelled = false;
    void requestJson<AlertViewJson>(path, { cache: 'no-store' }).then((r) => {
      if (cancelled) return;
      setState(
        r.ok
          ? { status: 'success', data: r.value }
          : { status: 'error', error: new Error(r.message) },
      );
    });
    return () => {
      cancelled = true;
    };
  }, [path]);

  const answer = useCallback(
    async (value: 'me' | 'not-me') => {
      setSending(true);
      setAnswerError(null);
      const r = await requestJson<AlertViewJson>(
        path,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ answer: value }),
        },
        { changes: true },
      );
      if (r.ok) setState({ status: 'success', data: r.value });
      else setAnswerError(r.message);
      setSending(false);
    },
    [path],
  );

  return { state, answer, sending, answerError };
}
