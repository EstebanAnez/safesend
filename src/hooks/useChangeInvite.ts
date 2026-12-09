'use client';

import { useCallback, useEffect, useState } from 'react';
import type { AsyncState } from '@/domain/types';
import { requestJson } from '@/lib/request';
import { useBaseAccount } from '@/hooks/useBaseAccount';
import { changeTypedData } from '@/payee/eip712';
import type { ChangeApproved, ChangeInviteView } from '@/payee/views';
import { parseAddress } from '@/risk/address';

/**
 * Step 1 of a change of address (D26), on the payee's phone: connect the
 * wallet that is verified NOW, name the new address, sign the approval.
 * Step 2 is the new wallet's own verification (the returned link).
 */
export type ChangeStep =
  | { kind: 'idle' }
  | { kind: 'connecting' }
  | { kind: 'signing' }
  | { kind: 'submitting' }
  | { kind: 'approved'; result: ChangeApproved }
  | { kind: 'error'; message: string };

export function useChangeInvite(token: string) {
  const [view, setView] = useState<AsyncState<ChangeInviteView>>({ status: 'loading' });
  const [step, setStep] = useState<ChangeStep>({ kind: 'idle' });
  const wallet = useBaseAccount();

  useEffect(() => {
    let cancelled = false;
    void requestJson<ChangeInviteView>(`/api/payee/change/${encodeURIComponent(token)}`, {
      cache: 'no-store',
    }).then((r) => {
      if (cancelled) return;
      setView(
        r.ok
          ? { status: 'success', data: r.value }
          : { status: 'error', error: new Error(r.message) },
      );
    });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const connectWallet = useCallback(async () => {
    setStep({ kind: 'connecting' });
    const problem = await wallet.connectWallet();
    setStep(problem ? { kind: 'error', message: problem } : { kind: 'idle' });
  }, [wallet]);

  const approve = useCallback(
    async (newAddressInput: string) => {
      if (view.status !== 'success' || !wallet.address) return;
      const parsed = parseAddress(newAddressInput);
      if (!parsed.ok)
        return setStep({
          kind: 'error',
          message: 'That new address is not valid. Check it and try again.',
        });
      const v = view.data;
      setStep({ kind: 'signing' });
      const signature = await wallet.signTypedData(
        changeTypedData(v.org, v.payee, v.invite, wallet.address, parsed.address),
      );
      if (!signature)
        return setStep({
          kind: 'error',
          message: 'The signature was cancelled or failed. Nothing changed.',
        });
      setStep({ kind: 'submitting' });
      const r = await requestJson<ChangeApproved>(
        '/api/payee/change/approve',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            token,
            currentWallet: wallet.address,
            newAddress: parsed.address,
            signature,
          }),
        },
        { changes: true, timeoutMs: 30_000 },
      );
      setStep(r.ok ? { kind: 'approved', result: r.value } : { kind: 'error', message: r.message });
    },
    [view, wallet, token],
  );

  return {
    view,
    step,
    address: wallet.address,
    connectWallet,
    approve,
    disconnect: wallet.disconnect,
  };
}
