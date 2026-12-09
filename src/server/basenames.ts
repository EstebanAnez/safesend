import { namehash, zeroAddress } from 'viem';
import type { Address } from 'viem';
import { confirmedBasename, isDisplayableBasename, reverseNode } from '@/risk/basename';
import type { NameReader } from './chain';

/**
 * Looks up an address's primary Basename on Base Sepolia (D39): the reverse
 * record, then the forward check. Any failure means "no name": a name is only
 * ever decoration, so an RPC hiccup must never surface as an error.
 */

const TTL_MS = 10 * 60_000;
const MAX_CACHE = 2_000;
const cache = new Map<string, { name: string | null; at: number }>();

export async function lookupBasename(
  address: Address,
  reader: NameReader,
  now: number = Date.now(),
): Promise<string | null> {
  const key = address.toLowerCase();
  const hit = cache.get(key);
  if (hit && now - hit.at < TTL_MS) return hit.name;
  const name = await resolve(address, reader);
  if (cache.size >= MAX_CACHE) cache.clear();
  cache.set(key, { name, at: now });
  return name;
}

async function resolve(address: Address, reader: NameReader): Promise<string | null> {
  try {
    const reverse = await reader.reverseName(reverseNode(address));
    if (!isDisplayableBasename(reverse)) return null;
    const node = namehash(reverse);
    const resolver = await reader.resolver(node);
    if (resolver === zeroAddress) return null;
    return confirmedBasename(address, reverse, await reader.addr(resolver, node));
  } catch {
    return null;
  }
}

/** Tests only. */
export function clearBasenameCache() {
  cache.clear();
}
