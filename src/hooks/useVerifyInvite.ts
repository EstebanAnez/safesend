'use client';

import { useCallback, useEffect, useState } from 'react';
import type { Address } from 'viem';
import { useConnect, useConnection, useConnectors, useDisconnect, useSignTypedData } from 'wagmi';
import type { AsyncState } from '@/domain/types';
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
  const connection = useConnection();
  const connectors = useConnectors();
  const connect = useConnect();
  const { disconnect } = useDisconnect();
  const sign = useSignTypedData();

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/payee/invite/${encodeURIComponent(token)}`, { cache: 'no-store' })
      .then(async (res) => {
        const data = (await res.json()) as InviteView & { error?: string };
        if (cancelled) return;
        if (!res.ok) throw new Error(data.error ?? 'This link is not valid.');
        setInvite({ status: 'success', data });
      })
      .catch((error: unknown) => {
        if (!cancelled)
          setInvite({
            status: 'error',
            error: error instanceof Error ? error : new Error(String(error)),
          });
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const address = connection.address as Address | undefined;

  const connectWallet = useCallback(async () => {
    const connector = connectors[0];
    if (!connector) return setStep({ kind: 'error', message: 'No wallet connector is available.' });
    setStep({ kind: 'connecting' });
    try {
      await connect.mutateAsync({ connector });
      setStep({ kind: 'idle' });
    } catch {
      setStep({ kind: 'error', message: 'The wallet didn’t connect. Try again.' });
    }
  }, [connect, connectors]);

  const signAndSubmit = useCallback(async () => {
    if (invite.status !== 'success' || !address) return;
    const view = invite.data;
    // The same message the server will rebuild from the stored invite.
    const typedData = verificationTypedData(view.org, view.payee, view.invite, address);
    setStep({ kind: 'signing' });
    let signature: string;
    try {
      signature = await sign.mutateAsync(typedData);
    } catch {
      return setStep({
        kind: 'error',
        message: 'The signature was cancelled or failed. Nothing was sent.',
      });
    }
    setStep({ kind: 'submitting' });
    try {
      const res = await fetch('/api/payee/verify', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token, wallet: address, signature }),
      });
      const data = (await res.json().catch(() => ({}))) as { payee?: PayeeView; error?: string };
      if (res.ok && data.payee) setStep({ kind: 'done', payee: data.payee });
      else
        setStep({
          kind: 'error',
          message: data.error ?? 'SafeSend couldn’t verify this. Try again.',
        });
    } catch {
      setStep({
        kind: 'error',
        message: 'Network error. Your signature was not saved. Try again.',
      });
    }
  }, [invite, address, sign, token]);

  return { invite, step, address, connectWallet, signAndSubmit, disconnect };
}
