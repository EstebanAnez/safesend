'use client';

import { useCallback, useEffect, useState } from 'react';
import type { Address, Hex } from 'viem';
import type { ChangeAlert } from '@/payee/types';
import type { CheckResultJson, ExecutionJson, PayeeView } from '@/payee/views';

export interface AttestationPlanJson {
  payer: Address;
  calls: { to: Address; data: Hex }[];
  registersSchema: boolean;
}

/**
 * Presenter actions. The passcode is typed by the presenter and kept in this
 * tab's sessionStorage only; it is checked server-side against DEMO_ADMIN_KEY.
 */
const STORAGE_KEY = 'safesend-presenter-passcode';

/** One payout row as the batch-check route expects it (amount in USDC, e.g. "1200.5"). */
export interface BatchRowRequest {
  key: string;
  name: string;
  address: string;
  amount: string;
  memo?: string;
  amountRelease?: { by: string; why: string; secondBy?: string };
}

export type AdminResult<T> = { ok: true; value: T } | { ok: false; message: string };

export function usePayeeAdmin() {
  const [passcode, setPasscodeState] = useState('');
  useEffect(() => {
    setPasscodeState(sessionStorage.getItem(STORAGE_KEY) ?? '');
  }, []);
  const setPasscode = useCallback((value: string) => {
    setPasscodeState(value);
    sessionStorage.setItem(STORAGE_KEY, value);
  }, []);

  const call = useCallback(
    async <T>(
      path: string,
      body?: unknown,
      method: 'GET' | 'POST' = 'POST',
    ): Promise<AdminResult<T>> => {
      try {
        const res = await fetch(path, {
          method,
          headers: { 'content-type': 'application/json', 'x-demo-admin-key': passcode },
          ...(method === 'POST' ? { body: JSON.stringify(body ?? {}) } : { cache: 'no-store' }),
        });
        const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
        return res.ok
          ? { ok: true, value: data }
          : { ok: false, message: data.error ?? `HTTP ${res.status}` };
      } catch {
        return { ok: false, message: 'Network error. Check the connection and try again.' };
      }
    },
    [passcode],
  );

  const createPayee = useCallback(
    (name: string, expectedAddress: string) =>
      call<{ payee: { id: string; name: string }; token: string }>('/api/payee/payees', {
        name,
        expectedAddress,
      }),
    [call],
  );
  const newLink = useCallback(
    (payeeId: string) =>
      call<{ token: string }>(`/api/payee/payees/${encodeURIComponent(payeeId)}/invite`),
    [call],
  );
  const reset = useCallback(() => call<{ ok: true }>('/api/payee/reset'), [call]);
  const checkBatch = useCallback(
    (rows: BatchRowRequest[]) =>
      call<{ results: { key: string; result: CheckResultJson }[] }>('/api/payee/payouts/check', {
        rows,
      }),
    [call],
  );
  /** The server reads the transaction itself and records only what it paid (D31). */
  const recordExecution = useCallback(
    (txHash: string, rows: { key: string; name: string; address: string; amount: string }[]) =>
      call<ExecutionJson>('/api/payee/payouts/executed', { txHash, rows }),
    [call],
  );
  const changeLink = useCallback(
    (payeeId: string) =>
      call<{ token: string }>(`/api/payee/payees/${encodeURIComponent(payeeId)}/change-link`),
    [call],
  );
  const manualReverify = useCallback(
    (payeeId: string, body: { newAddress: string; note: string; by: string }) =>
      call<{ payee: { id: string } }>(
        `/api/payee/payees/${encodeURIComponent(payeeId)}/manual`,
        body,
      ),
    [call],
  );

  /** Demo outbox (D35): the "Was this you?" messages that would have been sent. */
  const listAlerts = useCallback(
    (payeeId: string) =>
      call<{ alerts: ChangeAlert[] }>(
        `/api/payee/payees/${encodeURIComponent(payeeId)}/alerts`,
        undefined,
        'GET',
      ),
    [call],
  );
  /** The calls the payer's wallet sends to publish a verification onchain (D34). */
  const attestationPlan = useCallback(
    (payeeId: string) =>
      call<AttestationPlanJson>(
        `/api/payee/payees/${encodeURIComponent(payeeId)}/attestation`,
        undefined,
        'GET',
      ),
    [call],
  );
  const unfreeze = useCallback(
    (payeeId: string, body: { by: string; note: string }) =>
      call<{ payee: { id: string } }>(
        `/api/payee/payees/${encodeURIComponent(payeeId)}/unfreeze`,
        body,
      ),
    [call],
  );
  /** The server reads the transaction itself and records the stamp only if the chain shows it. */
  const recordAttestation = useCallback(
    (payeeId: string, txHash: string) =>
      call<{ payee: PayeeView }>(`/api/payee/payees/${encodeURIComponent(payeeId)}/attestation`, {
        txHash,
      }),
    [call],
  );

  /** Revoke a stale stamp after an address change (D34). */
  const revocationPlan = useCallback(
    (payeeId: string, uid: string) =>
      call<AttestationPlanJson>(
        `/api/payee/payees/${encodeURIComponent(payeeId)}/attestation/revoke?uid=${encodeURIComponent(uid)}`,
        undefined,
        'GET',
      ),
    [call],
  );
  const recordRevocation = useCallback(
    (payeeId: string, uid: string, txHash: string) =>
      call<{ payee: PayeeView }>(
        `/api/payee/payees/${encodeURIComponent(payeeId)}/attestation/revoke`,
        { uid, txHash },
      ),
    [call],
  );

  return {
    passcode,
    setPasscode,
    createPayee,
    newLink,
    reset,
    changeLink,
    manualReverify,
    checkBatch,
    recordExecution,
    listAlerts,
    unfreeze,
    attestationPlan,
    recordAttestation,
    revocationPlan,
    recordRevocation,
  };
}
