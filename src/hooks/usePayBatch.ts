'use client';

import { useCallback, useEffect, useState } from 'react';
import { erc20Abi } from 'viem';
import type { Address, Hex } from 'viem';
import { baseSepolia } from 'viem/chains';
import { useConfig, useConnection } from 'wagmi';
import {
  getCapabilities,
  getConnection,
  readContract,
  sendCalls,
  sendTransaction,
  switchChain,
  waitForCallsStatus,
  waitForTransactionReceipt,
} from 'wagmi/actions';
import { CANONICAL_USDC } from '@/config/chain';
import type { FreshCheck, PayRow } from '@/payee/execute';
import { UpgradeRejectedError, executePayment } from '@/payee/payFlow';
import type { PayMode, PayPhase } from '@/payee/payFlow';
import type { ExecutionJson } from '@/payee/views';

/** How long to wait for the payment to be mined before telling the payer to check. */
const CONFIRM_TIMEOUT_MS = 120_000;
/** Per-row ids carry their transaction hashes. */
const ROWS_PREFIX = 'rows:';

/** The JSON-RPC error code anywhere in a wagmi/viem error's cause chain. */
function rpcCode(e: unknown): number | undefined {
  let cur: unknown = e;
  for (let i = 0; i < 8 && cur && typeof cur === 'object'; i += 1) {
    const code = (cur as { code?: unknown }).code;
    if (typeof code === 'number') return code;
    cur = (cur as { cause?: unknown }).cause;
  }
  return undefined;
}

/**
 * Pay allowed rows from the connected wallet (D31, D41). The order and every
 * check live in executePayment (pure, tested); this hook supplies the wallet
 * and chain calls, and decides the approval mode from the wallet's own
 * capabilities before anything is signed.
 */
export function usePayBatch(params: {
  payer: Address;
  recheck: (rows: readonly PayRow[]) => Promise<FreshCheck[] | string>;
  record: (txHash: Hex, rows: readonly PayRow[]) => Promise<ExecutionJson | string>;
}) {
  const config = useConfig();
  const connection = useConnection();
  const [phase, setPhase] = useState<PayPhase>({ kind: 'idle' });
  const [detected, setDetected] = useState<PayMode | null>(null);
  const [forcePerRow, setForcePerRow] = useState(false);
  const { payer, recheck, record } = params;
  const address = connection.address as Address | undefined;

  // Ask the wallet what it can do on Base Sepolia (EIP-5792 wallet_getCapabilities).
  useEffect(() => {
    if (!address) {
      setDetected(null);
      return;
    }
    let cancelled = false;
    setDetected(null);
    getCapabilities(config, { account: address, chainId: baseSepolia.id })
      .then((caps) => {
        const status = (caps as { atomic?: { status?: string } } | undefined)?.atomic?.status;
        if (cancelled) return;
        setDetected(
          status === 'supported'
            ? 'one-approval'
            : status === 'ready'
              ? 'one-approval-after-upgrade'
              : 'per-row',
        );
      })
      .catch(() => {
        if (!cancelled) setDetected('per-row');
      });
    return () => {
      cancelled = true;
    };
  }, [address, config]);

  const mode: PayMode | null = forcePerRow ? 'per-row' : detected;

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
          if (getConnection(config).chainId !== baseSepolia.id) {
            await switchChain(config, { chainId: baseSepolia.id });
          }
          if (mode === 'per-row') {
            // One transaction and one approval per row. If the payer stops
            // approving partway, what was sent is still recorded.
            const hashes: Hex[] = [];
            for (const call of calls) {
              try {
                hashes.push(
                  await sendTransaction(config, {
                    chainId: baseSepolia.id,
                    to: call.to,
                    data: call.data,
                  }),
                );
              } catch (e) {
                if (hashes.length === 0) throw e;
                break;
              }
            }
            return `${ROWS_PREFIX}${hashes.join(',')}`;
          }
          try {
            const { id } = await sendCalls(config, {
              chainId: baseSepolia.id,
              calls,
              // All rows or none; never a silent switch to per-row sends.
              forceAtomic: true,
            });
            return id;
          } catch (e) {
            if (rpcCode(e) === 5750) throw new UpgradeRejectedError();
            throw e;
          }
        },
        waitForCalls: async (id) => {
          if (id.startsWith(ROWS_PREFIX)) {
            const hashes = id.slice(ROWS_PREFIX.length).split(',').filter(Boolean) as Hex[];
            const receipts = await Promise.all(
              hashes.map((hash) =>
                waitForTransactionReceipt(config, {
                  chainId: baseSepolia.id,
                  hash,
                  timeout: CONFIRM_TIMEOUT_MS,
                }),
              ),
            );
            return {
              status: receipts.every((r) => r.status === 'success') ? 'success' : 'failure',
              txHashes: hashes,
            };
          }
          const result = await waitForCallsStatus(config, { id, timeout: CONFIRM_TIMEOUT_MS });
          return {
            status: result.status === 'success' ? 'success' : 'failure',
            txHashes: (result.receipts ?? []).map((r) => r.transactionHash),
          };
        },
        onPhase: setPhase,
      }),
    [address, config, mode, payer, recheck, record],
  );

  const reset = useCallback(() => setPhase({ kind: 'idle' }), []);
  const switchToPerRow = useCallback(() => {
    setForcePerRow(true);
    setPhase({ kind: 'idle' });
  }, []);
  return { phase, pay, reset, mode, switchToPerRow };
}
