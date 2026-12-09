'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Address, TypedDataDefinition } from 'viem';
import {
  useConnect,
  useConnection,
  useConnectors,
  useDisconnect,
  useSignTypedData,
  useSwitchChain,
} from 'wagmi';
import { baseSepolia } from 'wagmi/chains';
import { walletOptions } from '@/lib/walletOptions';
import type { WalletOption } from '@/lib/walletOptions';
import type { PAYEE_CHECK_TYPES } from '@/payee/eip712';

/** Only Payee Check messages are ever signed here. */
type PayeeCheckTypedData = TypedDataDefinition<
  typeof PAYEE_CHECK_TYPES,
  keyof typeof PAYEE_CHECK_TYPES
>;

/**
 * Connect a wallet (a browser wallet such as MetaMask, or Coinbase Wallet),
 * keep it on Base Sepolia, and sign Payee Check messages (D27, D41).
 * Signing is free: never a transaction.
 */
export function useWallet() {
  const connection = useConnection();
  const connectors = useConnectors();
  const connect = useConnect();
  const { disconnect } = useDisconnect();
  const switchChain = useSwitchChain();
  const sign = useSignTypedData();
  const [connecting, setConnecting] = useState(false);
  const [hasInjected, setHasInjected] = useState(false);

  useEffect(() => {
    setHasInjected(Boolean((window as Window & { ethereum?: unknown }).ethereum));
  }, []);

  const options: WalletOption[] = useMemo(
    () =>
      walletOptions(
        connectors.map((c) => ({ uid: c.uid, id: c.id, name: c.name, type: c.type })),
        hasInjected,
      ),
    [connectors, hasInjected],
  );

  const address = connection.address as Address | undefined;
  const kind: WalletOption['kind'] | null = !connection.connector
    ? null
    : connection.connector.type === 'baseAccount'
      ? 'coinbase'
      : 'browser';

  /** Returns an error message, or null when connected. */
  const connectWallet = useCallback(
    async (uid: string): Promise<string | null> => {
      const connector = connectors.find((c) => c.uid === uid);
      if (!connector) return 'That wallet is not available in this browser.';
      setConnecting(true);
      try {
        await connect.mutateAsync({ connector, chainId: baseSepolia.id });
        return null;
      } catch {
        return 'The wallet didn’t connect. Try again.';
      } finally {
        setConnecting(false);
      }
    },
    [connect, connectors],
  );

  /** Puts the wallet on Base Sepolia (adding the network if needed). Returns an error or null. */
  const ensureChain = useCallback(async (): Promise<string | null> => {
    if (connection.chainId === baseSepolia.id) return null;
    try {
      await switchChain.mutateAsync({ chainId: baseSepolia.id });
      return null;
    } catch {
      return 'Switch your wallet to Base Sepolia (the test network) and try again.';
    }
  }, [connection.chainId, switchChain]);

  /** Returns the signature, or null if the user cancelled or the wallet failed. */
  const signTypedData = useCallback(
    async (typedData: PayeeCheckTypedData): Promise<string | null> => {
      if (await ensureChain()) return null;
      try {
        return await sign.mutateAsync(typedData);
      } catch {
        return null;
      }
    },
    [ensureChain, sign],
  );

  return {
    address,
    kind,
    options,
    connecting,
    connectWallet,
    disconnect,
    ensureChain,
    signTypedData,
  };
}
