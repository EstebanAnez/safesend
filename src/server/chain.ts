import { createPublicClient, http } from 'viem';
import { baseSepolia } from 'viem/chains';
import type { TypedDataVerifier } from './signature';

/**
 * Server-side Base Sepolia access for signature checks (ERC-1271 and ERC-6492
 * need eth_call). Uses BASE_SEPOLIA_RPC_URL, a server-only variable (never
 * NEXT_PUBLIC_). Never log the URL: it usually carries an API key.
 */
export type ServerVerifier =
  | { source: 'configured'; verifier: TypedDataVerifier }
  /** Local dev only: the rate-limited public endpoint. */
  | { source: 'public-fallback'; verifier: TypedDataVerifier }
  | { source: 'missing' };

function baseSepoliaClient(url?: string) {
  return createPublicClient({ chain: baseSepolia, transport: http(url) });
}

export function getServerVerifier(env: NodeJS.ProcessEnv = process.env): ServerVerifier {
  const url = env.BASE_SEPOLIA_RPC_URL?.trim();
  if (url) return { source: 'configured', verifier: baseSepoliaClient(url) };
  if (env.NODE_ENV !== 'production') {
    return { source: 'public-fallback', verifier: baseSepoliaClient() };
  }
  return { source: 'missing' };
}
