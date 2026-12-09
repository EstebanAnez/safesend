'use client';

import { useCallback, useEffect, useState } from 'react';
import type { AsyncState } from '@/domain/types';
import { requestJson } from '@/lib/request';
import { useBaseAccount } from '@/hooks/useBaseAccount';
import { verificationTypedData } from '@/payee/eip712';
import type { InviteView, PayeeView } from '@/payee/views';

/**
 * The vendor's side (D26): load the invite, connect a wallet, sign the
 * EIP-712 message (free, no transaction) and submit it. The message is rebuilt
 * from the invite exactly as the server rebuilds it.
 */
export type VerifyStep =
  | { kind: 'idle' }
  | { kind: 'connecting' }
  | { kind: 'signing' }
  | { kind: 'submitting' }
  | { kind: 'done'; payee: PayeeView }
  | { kind: 'error'; message: string };

export function useVerifyInvite(token: string) {
  const [invite, setInvite] = useState<AsyncState<InviteView>>({ status: 'loading' });
  const [step, setStep] = useState<VerifyStep>({ kind: 'idle' });
  const wallet = useBaseAccount();
  const { address } = wallet;

  useEffect(() => {
    let cancelled = false;
    void requestJson<InviteView>(`/api/payee/invite/${encodeURIComponent(token)}`, {
      cache: 'no-store',
    }).then((r) => {
      if (cancelled) return;
      setInvite(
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

  const signAndSubmit = useCallback(async () => {
    if (invite.status !== 'success' || !address) return;
    const view = invite.data;
    // The same message the server will rebuild from the stored invite.
    const typedData = verificationTypedData(view.org, view.payee, view.invite, address);
    setStep({ kind: 'signing' });
    const signature = await wallet.signTypedData(typedData);
    if (!signature) {
      return setStep({
        kind: 'error',
        message: 'The signature was cancelled or failed. Nothing was sent.',
      });
    }
    setStep({ kind: 'submitting' });
    // The server may ask the chain about a smart wallet's signature, so it gets longer.
    const r = await requestJson<{ payee: PayeeView }>(
      '/api/payee/verify',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token, wallet: address, signature }),
      },
      { changes: true, timeoutMs: 30_000 },
    );
    setStep(r.ok ? { kind: 'done', payee: r.value.payee } : { kind: 'error', message: r.message });
  }, [invite, address, wallet, token]);

  return { invite, step, address, connectWallet, signAndSubmit, disconnect: wallet.disconnect };
}
