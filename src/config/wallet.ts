import { createConfig, http } from 'wagmi';
import { baseAccount } from 'wagmi/connectors';
import { baseSepolia } from 'wagmi/chains';

/**
 * Wallet connection for Payee Check (D25). Base Sepolia only. Base Account
 * (Coinbase's smart wallet SDK, @base-org/account) is what Coinbase Developer
 * Platform recommends for wagmi apps. Loaded only on pages that connect a
 * wallet, so /demo and the home page never ship the SDK.
 */
export const walletConfig = createConfig({
  chains: [baseSepolia],
  connectors: [baseAccount({ appName: 'SafeSend Payee Check' })],
  transports: { [baseSepolia.id]: http() },
  ssr: true,
});
