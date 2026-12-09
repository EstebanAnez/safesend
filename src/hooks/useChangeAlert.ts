'use client';

import { useCallback, useEffect, useState } from 'react';
import type { AsyncState } from '@/domain/types';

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
    fetch(path, { cache: 'no-store' })
      .then(async (res) => {
        const data = (await res.json()) as AlertViewJson & { error?: string };
        if (!res.ok) throw new Error(data.error ?? 'This link is not valid.');
        if (!cancelled) setState({ status: 'success', data });
      })
      .catch((e: unknown) => {
        if (!cancelled) {
          setState({ status: 'error', error: e instanceof Error ? e : new Error(String(e)) });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [path]);

  const answer = useCallback(
    async (value: 'me' | 'not-me') => {
      setSending(true);
      setAnswerError(null);
      try {
        const res = await fetch(path, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ answer: value }),
        });
        const data = (await res.json().catch(() => ({}))) as AlertViewJson & { error?: string };
        if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
        setState({ status: 'success', data });
      } catch (e: unknown) {
        setAnswerError(e instanceof Error ? e.message : 'Network error. Try again.');
      } finally {
        setSending(false);
      }
    },
    [path],
  );

  return { state, answer, sending, answerError };
}
