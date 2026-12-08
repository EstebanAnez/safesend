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

export function getServerVerifier(env: NodeJS.ProcessEnv = process.env): ServerVerifier {
  const url = env.BASE_SEPOLIA_RPC_URL?.trim();
  if (url) return { source: 'configured', verifier: baseSepoliaClient(url) };
  if (env.NODE_ENV !== 'production') {
    return { source: 'public-fallback', verifier: baseSepoliaClient() };
  }
  return { source: 'missing' };
}

/** Whether an EAS schema is registered on Base Sepolia (D34). */
export interface SchemaChecker {
  isRegistered(uid: `0x${string}`): Promise<boolean>;
}

const SCHEMA_RECORD_ABI = [
  {
    type: 'function',
    name: 'getSchema',
    stateMutability: 'view',
    inputs: [{ name: 'uid', type: 'bytes32' }],
    outputs: [
      {
        type: 'tuple',
        components: [
          { name: 'uid', type: 'bytes32' },
          { name: 'resolver', type: 'address' },
          { name: 'revocable', type: 'bool' },
          { name: 'schema', type: 'string' },
        ],
      },
    ],
  },
] as const;

export function getSchemaChecker(
  registry: `0x${string}`,
  env: NodeJS.ProcessEnv = process.env,
): SchemaChecker | null {
  const url = env.BASE_SEPOLIA_RPC_URL?.trim();
  if (!url && env.NODE_ENV === 'production') return null;
  const client = baseSepoliaClient(url || undefined);
  return {
    async isRegistered(uid) {
      const record = await client.readContract({
        address: registry,
        abi: SCHEMA_RECORD_ABI,
        functionName: 'getSchema',
        args: [uid],
      });
      return record.uid === uid;
    },
  };
}
