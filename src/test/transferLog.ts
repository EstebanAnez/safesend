import { encodeAbiParameters, pad, toEventSelector } from 'viem';
import type { Address, Log } from 'viem';
import { CANONICAL_USDC } from '@/config/chain';

const TRANSFER = toEventSelector('Transfer(address,address,uint256)');

/** A raw ERC-20 Transfer log, as a receipt would carry it. */
export function transferLog(opts: {
  token?: Address;
  from: Address;
  to: Address;
  value: bigint;
  logIndex: number;
}): Log {
  return {
    address: opts.token ?? CANONICAL_USDC.address,
    topics: [TRANSFER, pad(opts.from), pad(opts.to)],
    data: encodeAbiParameters([{ type: 'uint256' }], [opts.value]),
    blockHash: `0x${'1'.repeat(64)}`,
    blockNumber: 1n,
    logIndex: opts.logIndex,
    transactionHash: `0x${'2'.repeat(64)}`,
    transactionIndex: 0,
    removed: false,
  };
}
