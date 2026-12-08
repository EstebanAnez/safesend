'use client';

import { useCallback, useState } from 'react';
import { erc20Abi } from 'viem';
import type { Address, Hex } from 'viem';
import { baseSepolia } from 'viem/chains';
import { useConfig, useConnection } from 'wagmi';
import { readContract, sendCalls, waitForCallsStatus } from 'wagmi/actions';
import { CANONICAL_USDC } from '@/config/chain';
import type { FreshCheck, PayRow } from '@/payee/execute';
import { executePayment } from '@/payee/payFlow';
import type { PayPhase } from '@/payee/payFlow';
import type { ExecutionJson } from '@/payee/views';

/** How long to wait for the batch to be mined before telling the payer to check. */
const CONFIRM_TIMEOUT_MS = 120_000;

/**
 * Pay allowed rows from the connected Base Account in one approval (D31).
 * The order and every check live in executePayment (pure, tested); this hook
 * only supplies the wallet and chain calls.
 */
export function usePayBatch(params: {
  payer: Address;
  recheck: (rows: readonly PayRow[]) => Promise<FreshCheck[] | string>;
  record: (txHash: Hex, rows: readonly PayRow[]) => Promise<ExecutionJson | string>;
}) {
  const config = useConfig();
  const connection = useConnection();
  const [phase, setPhase] = useState<PayPhase>({ kind: 'idle' });
  const { payer, recheck, record } = params;
  const address = connection.address as Address | undefined;

  const pay = useCallback(
    (rows: readonly PayRow[]) =>
      executePayment(rows, payer, {
        recheck,
        record,
        connectedAddress: () => address,
        usdcBalance: async (owner) => {
          try {
            return await readContract(config, {
              chainId: baseSepolia.id,
              address: CANONICAL_USDC.address,
              abi: erc20Abi,
              functionName: 'balanceOf',
              args: [owner],
            });
          } catch {
            return null;
          }
        },
        sendCalls: async (calls) => {
          const { id } = await sendCalls(config, {
            chainId: baseSepolia.id,
            calls,
            // Wallets without EIP-5792 get one transaction per row instead.
            experimental_fallback: true,
          });
          return id;
        },
        waitForCalls: async (id) => {
          const result = await waitForCallsStatus(config, { id, timeout: CONFIRM_TIMEOUT_MS });
          return {
            status: result.status === 'success' ? 'success' : 'failure',
            txHashes: (result.receipts ?? []).map((r) => r.transactionHash),
          };
        },
        onPhase: setPhase,
      }),
    [address, config, payer, recheck, record],
  );

  const reset = useCallback(() => setPhase({ kind: 'idle' }), []);
  return { phase, pay, reset, address };
}
