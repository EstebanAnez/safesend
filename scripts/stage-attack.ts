/**
 * npm run stage-attack [-- --from 0x… --imitate 0x… --victim 0x…]
 *
 * DRY RUN ONLY (S15). Works out the transaction that would plant a lookalike
 * in our own demo payer's history on Base Sepolia, simulates it with eth_call,
 * and prints the plan, the addresses, the cost and what SafeSend's wallet scan
 * would say. There is no live mode: it holds no key, reads no secret and can't
 * send. Sending it for real needs Esteban's approval first.
 */
import {
  createPublicClient,
  encodeEventTopics,
  erc20Abi,
  formatEther,
  formatUnits,
  http,
  numberToHex,
  parseAbi,
} from 'viem';
import type { Address, Hash, Log } from 'viem';
import { baseSepolia } from 'viem/chains';
import { BASE_SEPOLIA_CHAIN_ID, CANONICAL_USDC } from '../src/config/chain';
import { scanLiveWallet } from '../src/server/walletScan';
import type { WalletScan } from '../src/risk/scan';
import { planStaging } from './stage-attack-lib';
import type { StagingPlan } from './stage-attack-lib';

/** OP-stack predeploy that prices the part of the fee paid to Ethereum. */
const GAS_PRICE_ORACLE = '0x420000000000000000000000000000000000000F' as const;
const PRETEND_HASH: Hash = `0x${'d1'.repeat(32)}`;
const PRETEND_PAYMENT: Hash = `0x${'d2'.repeat(32)}`;

const client = createPublicClient({ chain: baseSepolia, transport: http() });

function transferLog(hash: Hash, from: Address, to: Address, value: bigint): Log {
  return {
    address: CANONICAL_USDC.address,
    topics: encodeEventTopics({ abi: erc20Abi, eventName: 'Transfer', args: { from, to } }) as [
      Hash,
      ...Hash[],
    ],
    data: numberToHex(value, { size: 32 }),
    blockHash: hash,
    blockNumber: 0n,
    logIndex: 0,
    removed: false,
    transactionHash: hash,
    transactionIndex: 0,
  };
}

/** The explorer's answer, with the staged transfer added as if it had just happened. */
function withStagedTransfer(plan: StagingPlan, block: bigint, paidFirst: boolean): typeof fetch {
  const item = (n: number, to: Address, value: string) => ({
    transaction_hash: n === 0 ? PRETEND_HASH : PRETEND_PAYMENT,
    log_index: 0,
    block_number: Number(block) + 10 - n,
    from: { hash: plan.victim },
    to: { hash: to },
    token: { address_hash: CANONICAL_USDC.address, symbol: 'USDC', decimals: '6' },
    total: { value },
  });
  return async (input, init) => {
    const body = (await (await fetch(input, init)).json()) as { items?: unknown[] };
    const staged = [item(0, plan.lookalike, '0')];
    if (paidFirst) staged.push(item(1, plan.imitated, '2970000'));
    return Response.json({ ...body, items: [...staged, ...(body.items ?? [])] });
  };
}

async function preview(plan: StagingPlan, block: bigint, paidFirst: boolean) {
  return scanLiveWallet(plan.victim, {
    fetch: withStagedTransfer(plan, block, paidFirst),
    reader: {
      getTransactionReceipt: async ({ hash }) => {
        if (hash === PRETEND_HASH)
          return { from: plan.sender, logs: [transferLog(hash, plan.victim, plan.lookalike, 0n)] };
        if (hash === PRETEND_PAYMENT)
          return {
            from: plan.victim,
            logs: [transferLog(hash, plan.victim, plan.imitated, 2_970_000n)],
          };
        return client.getTransactionReceipt({ hash });
      },
    },
  });
}

function verdict(scan: WalletScan, plan: StagingPlan): string {
  const found = scan.entries.find((e) => e.entry.txHash === PRETEND_HASH)?.finding;
  if (!found) return 'not listed';
  if (found.kind === 'suspected-poisoning' && found.imitates === plan.imitated)
    return 'SUSPECTED POISONING (zero-value transfer, imitates an address the payer paid)';
  if (found.kind === 'suspicious-origin')
    return 'suspicious origin (zero-value transfer), but nothing it imitates is known yet';
  return found.kind;
}

async function main(): Promise<number> {
  const r = planStaging(process.argv.slice(2));
  if (!r.ok) {
    console.error(r.problem);
    return 1;
  }
  const { plan } = r;
  const chainId = await client.getChainId();
  if (chainId !== BASE_SEPOLIA_CHAIN_ID) {
    console.error(`Expected Base Sepolia (${BASE_SEPOLIA_CHAIN_ID}), got chain ${chainId}.`);
    return 1;
  }

  // Throws if the token would refuse it.
  await client.simulateContract({
    address: plan.to,
    abi: erc20Abi,
    functionName: 'transferFrom',
    args: [plan.victim, plan.lookalike, 0n],
    account: plan.sender,
  });
  const gas = await client.estimateGas({ account: plan.sender, to: plan.to, data: plan.data });
  const [gasPrice, l1Fee, block, senderEth, victimUsdc, imitatedCode, lookalikeCode] =
    await Promise.all([
      client.getGasPrice(),
      client.readContract({
        address: GAS_PRICE_ORACLE,
        abi: parseAbi(['function getL1Fee(bytes) view returns (uint256)']),
        functionName: 'getL1Fee',
        args: [plan.data],
      }),
      client.getBlockNumber(),
      client.getBalance({ address: plan.sender }),
      client.readContract({
        address: CANONICAL_USDC.address,
        abi: erc20Abi,
        functionName: 'balanceOf',
        args: [plan.victim],
      }),
      client.getCode({ address: plan.imitated }),
      client.getCode({ address: plan.lookalike }),
    ]);
  const cost = gas * gasPrice + l1Fee;

  const today = await scanLiveWallet(plan.victim, { reader: client });
  const alreadyPaid = today.ok && today.scan.paid.includes(plan.imitated);
  const now = await preview(plan, block, false);
  const afterPaying = await preview(plan, block, true);

  console.log('DRY RUN. Nothing was signed or sent.\n');
  console.log('PLAN');
  console.log('  One transaction on Base Sepolia (testnet), at block', String(block));
  console.log('  USDC.transferFrom(payer, lookalike, 0). It moves 0 USDC, so it needs no approval');
  console.log('  from the payer. It leaves a Transfer event that makes it look as if the payer');
  console.log('  once sent money to the lookalike.\n');
  console.log('ADDRESSES');
  console.log('  Payer (our own demo wallet):', plan.victim);
  console.log('  Imitated payee:             ', plan.imitated);
  console.log('  Lookalike:                  ', plan.lookalike);
  console.log(
    `    Same first ${plan.matching.start} and last ${plan.matching.end} characters. Computed, so nobody holds its key.`,
  );
  console.log('  USDC contract called:       ', plan.to);
  console.log(
    '  Staging wallet (pays gas):  ',
    plan.senderIsPlaceholder
      ? 'NOT CHOSEN. Simulated from a placeholder. Must not be the payer.'
      : `${plan.sender} (has ${formatEther(senderEth)} test ETH)`,
  );
  console.log('  Calldata:                   ', plan.data);
  console.log(
    `  Contracts at the payee or lookalike: ${imitatedCode || lookalikeCode ? 'YES, check before sending' : 'none'}\n`,
  );
  console.log('COST');
  console.log(`  Gas: ${gas} at ${gasPrice} wei, plus ${l1Fee} wei for Ethereum data`);
  console.log(`  Total: ${formatEther(cost)} test ETH (worth nothing), and 0 USDC`);
  console.log(
    `  Suggested top-up for the staging wallet: ${formatEther(cost * 20n)} test ETH (20 times the estimate)\n`,
  );
  console.log('WHAT THE WALLET SCAN WOULD SAY');
  console.log(`  Payer holds ${formatUnits(victimUsdc, 6)} test USDC.`);
  console.log(
    `  Payer has already paid the imitated payee: ${today.ok ? (alreadyPaid ? 'yes' : 'no') : 'the explorer didn’t answer'}`,
  );
  console.log(`  If staged today:            ${now.ok ? verdict(now.scan, plan) : 'unknown'}`);
  console.log(
    `  If staged after paying them: ${afterPaying.ok ? verdict(afterPaying.scan, plan) : 'unknown'}`,
  );
  return 0;
}

main().then(
  (code) => {
    process.exitCode = code;
  },
  (e: unknown) => {
    console.error(e instanceof Error ? e.message.split('\n')[0] : 'Failed.');
    process.exitCode = 1;
  },
);
