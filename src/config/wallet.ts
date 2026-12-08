import { createConfig, http } from 'wagmi';
import { baseAccount, injected } from 'wagmi/connectors';
import { baseSepolia } from 'wagmi/chains';

/**
 * Wallet connection for Payee Check (D25, D33). Base Sepolia only.
 *
 * - Browser wallets (`injected`): MetaMask's extension on a laptop, or
 *   MetaMask mobile's built-in browser on a phone. Wallets that announce
 *   themselves (EIP-6963) are listed by name automatically.
 * - Coinbase Wallet (the Base Account SDK, `@base-org/account`). Recently
 *   created Coinbase Wallet accounts are refused on Base Sepolia
 *   (base/account-sdk#363), so it is offered with that note.
 *
 * Loaded only on pages that connect a wallet, so /demo and the home page
 * never ship the SDKs.
 */
export const walletConfig = createConfig({
  chains: [baseSepolia],
  connectors: [injected(), baseAccount({ appName: 'SafeSend Payee Check' })],
  transports: { [baseSepolia.id]: http() },
  ssr: true,
});
