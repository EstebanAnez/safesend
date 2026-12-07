'use client';

import { useCallback, useState } from 'react';
import type { Address, TypedDataDefinition } from 'viem';
import type { PAYEE_CHECK_TYPES } from '@/payee/eip712';

/** Only Payee Check messages are ever signed here. */
type PayeeCheckTypedData = TypedDataDefinition<
  typeof PAYEE_CHECK_TYPES,
  keyof typeof PAYEE_CHECK_TYPES
>;
import { useConnect, useConnection, useConnectors, useDisconnect, useSignTypedData } from 'wagmi';

/**
 * Connect a Base Account and sign EIP-712 data (D27). Shared by the vendor's
 * verify and change pages. Signing is free: never a transaction.
 */
export function useBaseAccount() {
  const connection = useConnection();
  const connectors = useConnectors();
  const connect = useConnect();
  const { disconnect } = useDisconnect();
  const sign = useSignTypedData();
  const [connecting, setConnecting] = useState(false);

  const address = connection.address as Address | undefined;

  /** Returns an error message, or null when connected. */
  const connectWallet = useCallback(async (): Promise<string | null> => {
    const connector = connectors[0];
    if (!connector) return 'No wallet connector is available.';
    setConnecting(true);
    try {
      await connect.mutateAsync({ connector });
      return null;
    } catch {
      return 'The wallet didn’t connect. Try again.';
    } finally {
      setConnecting(false);
    }
  }, [connect, connectors]);

  /** Returns the signature, or null if the user cancelled or the wallet failed. */
  const signTypedData = useCallback(
    async (typedData: PayeeCheckTypedData): Promise<string | null> => {
      try {
        return await sign.mutateAsync(typedData);
      } catch {
        return null;
      }
    },
    [sign],
  );

  return { address, connecting, connectWallet, disconnect, signTypedData };
}
