'use client';

import { useCallback, useEffect, useState } from 'react';
import type { AsyncState } from '@/domain/types';
import { useWallet } from '@/hooks/useWallet';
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

/** Shown after a failed Coinbase Wallet signature (base/account-sdk#363, D33). */
const COINBASE_HINT =
  ' If Coinbase Wallet said Base Sepolia is not supported, that is a known Coinbase issue for new accounts: use a browser wallet such as MetaMask instead.';

export function useChangeInvite(token: string) {
  const [view, setView] = useState<AsyncState<ChangeInviteView>>({ status: 'loading' });
  const [step, setStep] = useState<ChangeStep>({ kind: 'idle' });
  const wallet = useWallet();

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/payee/change/${encodeURIComponent(token)}`, { cache: 'no-store' })
      .then(async (res) => {
        const data = (await res.json()) as ChangeInviteView & { error?: string };
        if (cancelled) return;
        if (!res.ok) throw new Error(data.error ?? 'This link is not valid.');
        setView({ status: 'success', data });
      })
      .catch((error: unknown) => {
        if (!cancelled)
          setView({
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
          message:
            'The signature was cancelled or failed. Nothing changed.' +
            (wallet.kind === 'coinbase' ? COINBASE_HINT : ''),
        });
      setStep({ kind: 'submitting' });
      try {
        const res = await fetch('/api/payee/change/approve', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            token,
            currentWallet: wallet.address,
            newAddress: parsed.address,
            signature,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as Partial<ChangeApproved> & {
          error?: string;
        };
        if (res.ok && data.payee && data.completionToken) {
          setStep({
            kind: 'approved',
            result: { payee: data.payee, completionToken: data.completionToken },
          });
        } else {
          setStep({
            kind: 'error',
            message: data.error ?? 'SafeSend couldn’t record the approval. Try again.',
          });
        }
      } catch {
        setStep({ kind: 'error', message: 'Network error. Nothing changed. Try again.' });
      }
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
    walletOptions: wallet.options,
  };
}
