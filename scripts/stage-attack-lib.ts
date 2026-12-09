import { encodeFunctionData, erc20Abi, getAddress, isAddress } from 'viem';
import type { Address, Hex } from 'viem';
import { CANONICAL_USDC } from '../src/config/chain';
import { verifiedAddress } from '../src/fixtures/payeeDemo';
import { mimic } from '../src/fixtures/scenarios';
import { compareAddresses } from '../src/risk/compare';

/** The demo's payer wallet: public, shown on the live site. */
export const DEMO_PAYER = getAddress('0x4C7b831a80654544696073777742037cAC4458FA');

/** Stands in for the staging wallet until Esteban picks one: nobody holds its key. */
export const PLACEHOLDER_SENDER = getAddress('0x000000000000000000000000000000000000dEaD');

export interface StagingPlan {
  /** Whose history the lookalike is planted in: our own demo payer. */
  victim: Address;
  /** The payee being imitated. */
  imitated: Address;
  /** Nobody holds its key: it's computed, not mined. */
  lookalike: Address;
  sender: Address;
  senderIsPlaceholder: boolean;
  matching: { start: number; end: number };
  to: Address;
  data: Hex;
}

export type PlanResult = { ok: true; plan: StagingPlan } | { ok: false; problem: string };

const FLAGS = ['--from', '--imitate', '--victim'] as const;

/**
 * The one transaction a real staging run would send: USDC
 * `transferFrom(victim, lookalike, 0)`. Moving nothing needs no allowance, so
 * it works without the victim's signature: that is the attack.
 */
export function planStaging(argv: readonly string[]): PlanResult {
  const values = new Map<string, Address>();
  for (let i = 0; i < argv.length; i += 2) {
    const flag = argv[i] ?? '';
    if (!FLAGS.some((f) => f === flag)) {
      return {
        ok: false,
        problem: `Unknown option ${flag}. This script only has a dry run: it can’t send anything.`,
      };
    }
    const value = argv[i + 1] ?? '';
    if (!isAddress(value)) return { ok: false, problem: `${flag} needs a valid address.` };
    values.set(flag, getAddress(value));
  }
  const victim = values.get('--victim') ?? DEMO_PAYER;
  const imitated = values.get('--imitate') ?? verifiedAddress('textiles-sucre');
  const sender = values.get('--from') ?? PLACEHOLDER_SENDER;
  // SafeSend's signer rule (D5) asks who sent the transaction: if it's the victim, it isn't an attack.
  if (sender === victim) {
    return { ok: false, problem: 'The staging wallet must not be the victim’s own wallet.' };
  }
  // Same seed as the sample batch, so the planted address is the one in the demo's blocked row.
  const lookalike = mimic(imitated, 4, 4, 'payee-demo-textiles');
  const c = compareAddresses(lookalike, imitated);
  return {
    ok: true,
    plan: {
      victim,
      imitated,
      lookalike,
      sender,
      senderIsPlaceholder: !values.has('--from'),
      matching: { start: c.prefixMatchLength, end: c.suffixMatchLength },
      to: CANONICAL_USDC.address,
      data: encodeFunctionData({
        abi: erc20Abi,
        functionName: 'transferFrom',
        args: [victim, lookalike, 0n],
      }),
    },
  };
}
