import { createPublicClient, http, type Log } from 'viem';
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

/** What confirming a payout needs: the transaction's receipt. */
export interface ReceiptReader {
  getTransactionReceipt(args: { hash: `0x${string}` }): Promise<{
    status: 'success' | 'reverted';
    logs: Log[];
  }>;
}

/** Same RPC rules as signatures: configured URL, or the public one outside production. */
export function getReceiptReader(env: NodeJS.ProcessEnv = process.env): ReceiptReader | null {
  const url = env.BASE_SEPOLIA_RPC_URL?.trim();
  if (url) return baseSepoliaClient(url);
  return env.NODE_ENV !== 'production' ? baseSepoliaClient() : null;
}

/** What a wallet scan needs (D33): who sent each transaction, and its logs. */
export interface ScanReader {
  getTransactionReceipt(args: { hash: `0x${string}` }): Promise<{
    from: `0x${string}`;
    logs: Log[];
  }>;
}

/** Same RPC rules; requests are batched because a scan reads up to 50 receipts. */
export function getScanReader(env: NodeJS.ProcessEnv = process.env): ScanReader | null {
  const url = env.BASE_SEPOLIA_RPC_URL?.trim();
  if (!url && env.NODE_ENV === 'production') return null;
  return createPublicClient({
    chain: baseSepolia,
    transport: http(url || undefined, { batch: { batchSize: 25 } }),
  });
}

export function getServerVerifier(env: NodeJS.ProcessEnv = process.env): ServerVerifier {
  const url = env.BASE_SEPOLIA_RPC_URL?.trim();
  if (url) return { source: 'configured', verifier: baseSepoliaClient(url) };
  if (env.NODE_ENV !== 'production') {
    return { source: 'public-fallback', verifier: baseSepoliaClient() };
  }
  return { source: 'missing' };
}
