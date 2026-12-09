import { createPublicClient, http, type Address, type Hex, type Log } from 'viem';
import { BASENAMES_ABI, BASENAMES_L2_RESOLVER, BASENAMES_REGISTRY } from '@/risk/basename';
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

/** The three contract reads Basenames display needs (D39). */
export interface NameReader {
  /** The primary name stored on the L2Resolver for a reverse node ('' if none). */
  reverseName(node: Hex): Promise<string>;
  /** The resolver the registry lists for a name's node. */
  resolver(node: Hex): Promise<Address>;
  /** The address a resolver returns for a name's node. */
  addr(resolver: Address, node: Hex): Promise<Address>;
}

/** Same RPC rules as receipts: configured URL, or the public one outside production. */
export function getNameReader(env: NodeJS.ProcessEnv = process.env): NameReader | null {
  const url = env.BASE_SEPOLIA_RPC_URL?.trim();
  if (!url && env.NODE_ENV === 'production') return null;
  const client = baseSepoliaClient(url || undefined);
  const abi = BASENAMES_ABI;
  return {
    reverseName: (node) =>
      client.readContract({
        address: BASENAMES_L2_RESOLVER,
        abi,
        functionName: 'name',
        args: [node],
      }),
    resolver: (node) =>
      client.readContract({
        address: BASENAMES_REGISTRY,
        abi,
        functionName: 'resolver',
        args: [node],
      }),
    addr: (resolver, node) =>
      client.readContract({ address: resolver, abi, functionName: 'addr', args: [node] }),
  };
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
