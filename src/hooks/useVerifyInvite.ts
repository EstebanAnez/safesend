'use client';

import { useCallback, useEffect, useState } from 'react';
import type { AsyncState } from '@/domain/types';
import { useWallet } from '@/hooks/useWallet';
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

/** Shown after a failed Coinbase Wallet signature (base/account-sdk#363, D33). */
const COINBASE_HINT =
  ' If Coinbase Wallet said Base Sepolia is not supported, that is a known Coinbase issue for new accounts: use a browser wallet such as MetaMask instead.';

export function useVerifyInvite(token: string) {
  const [invite, setInvite] = useState<AsyncState<InviteView>>({ status: 'loading' });
  const [step, setStep] = useState<VerifyStep>({ kind: 'idle' });
  const wallet = useWallet();
  const { address } = wallet;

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

  const connectWallet = useCallback(
    async (uid: string) => {
      setStep({ kind: 'connecting' });
      const problem = await wallet.connectWallet(uid);
      setStep(problem ? { kind: 'error', message: problem } : { kind: 'idle' });
    },
    [wallet],
  );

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
        message:
          'The signature was cancelled or failed. Nothing was sent.' +
          (wallet.kind === 'coinbase' ? COINBASE_HINT : ''),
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
  }, [invite, address, wallet, token]);

  return {
    invite,
    step,
    address,
    connectWallet,
    signAndSubmit,
    disconnect: wallet.disconnect,
    walletOptions: wallet.options,
  };
}
