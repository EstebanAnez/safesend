'use client';

import { useCallback, useState } from 'react';
import type { Address } from 'viem';
import { baseSepolia } from 'viem/chains';
import { useConfig, useConnection } from 'wagmi';
import { sendCalls, waitForCallsStatus } from 'wagmi/actions';
import { sameAddress } from '@/risk/address';
import type { AdminResult, AttestationPlanJson } from './usePayeeAdmin';

const CONFIRM_TIMEOUT_MS = 120_000;

export type PublishPhase =
  | { kind: 'idle' }
  | { kind: 'preparing' }
  | { kind: 'confirm-in-wallet'; registersSchema: boolean }
  | { kind: 'waiting' }
  | { kind: 'recording' }
  | { kind: 'done' }
  | { kind: 'error'; message: string };

/**
 * Publish one payee's verification as an EAS attestation from the payer's
 * wallet (D34): fetch the calls, send them in one approval, wait until mined,
 * then let the server read the receipt and record the stamp.
 */
export function usePublishAttestation(params: {
  plan: () => Promise<AdminResult<AttestationPlanJson>>;
  record: (txHash: string) => Promise<AdminResult<unknown>>;
}) {
  const config = useConfig();
  const connection = useConnection();
  const address = connection.address as Address | undefined;
  const [phase, setPhase] = useState<PublishPhase>({ kind: 'idle' });
  const { plan, record } = params;

  const publish = useCallback(async () => {
    const fail = (message: string) => setPhase({ kind: 'error', message });
    setPhase({ kind: 'preparing' });
    const p = await plan();
    if (!p.ok) return fail(p.message);
    if (!address) return fail('Connect the payer wallet first.');
    if (!sameAddress(address, p.value.payer)) {
      return fail('This isn’t the payer wallet. The stamp must come from the wallet payouts use.');
    }

    setPhase({ kind: 'confirm-in-wallet', registersSchema: p.value.registersSchema });
    let id: string;
    try {
      ({ id } = await sendCalls(config, {
        chainId: baseSepolia.id,
        calls: p.value.calls,
        experimental_fallback: true,
      }));
    } catch {
      return fail('The wallet didn’t send it. Nothing was published.');
    }

    setPhase({ kind: 'waiting' });
    let hashes: string[];
    try {
      const result = await waitForCallsStatus(config, { id, timeout: CONFIRM_TIMEOUT_MS });
      if (result.status !== 'success') return fail('The transaction failed onchain.');
      hashes = (result.receipts ?? []).map((r) => r.transactionHash);
    } catch {
      return fail('It’s taking a while to be mined. Check the explorer, then try again.');
    }

    // The attest call is last; with a wallet that sends one transaction per call, try the newest first.
    setPhase({ kind: 'recording' });
    let lastError = 'No transaction came back from the wallet.';
    for (const hash of [...hashes].reverse()) {
      const r = await record(hash);
      if (r.ok) return setPhase({ kind: 'done' });
      lastError = r.message;
    }
    return fail(lastError);
  }, [address, config, plan, record]);

  const reset = useCallback(() => setPhase({ kind: 'idle' }), []);
  return { phase, publish, reset, address };
}
