import { namehash, parseAbi, zeroAddress } from 'viem';
import type { Address, Hex } from 'viem';
import { sameAddress } from './address';

/**
 * Basenames display (D39): the human-readable name a Base Sepolia wallet chose
 * for itself (e.g. "karatum.basetest.eth"), shown next to an address that is
 * ALREADY verified. Display only: a name never makes an address trusted, never
 * changes a decision, and is never shown for an unverified address, because
 * anyone can register a name that looks like a supplier's.
 *
 * Contracts, checked onchain on Base Sepolia (2026-12-08):
 * - Registry 0x1493…2735: owner(namehash("basetest.eth")) is the Basenames
 *   BaseRegistrar 0xa0c7…5794.
 * - L2Resolver 0x6533…7eBA: the resolver of registered names, and where primary
 *   names are stored under the ENSIP-11 reverse node for Base Sepolia's coin type
 *   (0x80000000 | 84532 = 0x80014a34): namehash("<addr>.80014a34.reverse").
 */

export const BASENAMES_REGISTRY: Address = '0x1493b2567056c2181630115660963E13A8E32735';
export const BASENAMES_L2_RESOLVER: Address = '0x6533C94869D28fAA8dF77cc63f9e2b2D6Cf77eBA';
export const BASENAME_PARENT = 'basetest.eth';
/** ENSIP-11 coin type of Base Sepolia (chain 84532), in hex. */
export const BASE_SEPOLIA_COIN_TYPE_HEX = '80014a34';

export const BASENAMES_ABI = parseAbi([
  'function resolver(bytes32 node) view returns (address)',
  'function addr(bytes32 node) view returns (address)',
  'function name(bytes32 node) view returns (string)',
]);

/** The reverse node where an address's primary name is stored. */
export function reverseNode(address: Address): Hex {
  return namehash(`${address.toLowerCase().slice(2)}.${BASE_SEPOLIA_COIN_TYPE_HEX}.reverse`);
}

/**
 * Only plain names directly under basetest.eth: lowercase letters, digits and
 * hyphens, so a name can't hide lookalike Unicode characters or pose as another
 * parent ("coinbase.eth"). Anything else is not shown.
 */
export function isDisplayableBasename(name: string): boolean {
  if (name.length > 64 || !name.endsWith(`.${BASENAME_PARENT}`)) return false;
  const label = name.slice(0, -(BASENAME_PARENT.length + 1));
  return /^[a-z0-9]([a-z0-9-]{0,40}[a-z0-9])?$/.test(label);
}

/**
 * A reverse record is a claim anyone can write for their own address, naming
 * any string. It counts only if the name also resolves forward to that same
 * address (the standard ENS primary-name check), and is displayable.
 */
export function confirmedBasename(
  address: Address,
  reverseName: string,
  forwardAddress: Address | null,
): string | null {
  if (!reverseName || !isDisplayableBasename(reverseName)) return null;
  if (!forwardAddress || forwardAddress === zeroAddress) return null;
  return sameAddress(forwardAddress, address) ? reverseName : null;
}
