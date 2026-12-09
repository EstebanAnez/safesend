import type { Address } from 'viem';
import {
  DEMO_SEED,
  SAMPLE_BATCH_FULL_TOTAL,
  demoPayoutHistory,
  demoScale,
} from '@/fixtures/payeeDemo';
import { parseAddress } from '@/risk/address';
import type { DemoSeed } from './store/types';

/**
 * The demo org's payer wallet (D31): DEMO_PAYER_ADDRESS when set (Esteban's
 * Base Account; an address is public, but it is set server-side so it can't
 * be changed from a browser), otherwise the fixture's synthetic placeholder.
 */
export function configuredPayer(
  env: Readonly<Record<string, string | undefined>> = process.env,
): Address {
  const parsed = parseAddress(env.DEMO_PAYER_ADDRESS ?? '');
  return parsed.ok ? parsed.address : DEMO_SEED.org.payerAddress;
}

/** Default cap for the sample batch: what a lightly funded testnet payer can pay (D42). */
export const DEFAULT_DEMO_BATCH_TOTAL_USDC = 24;

/**
 * DEMO_BATCH_TOTAL_USDC: the most the sample batch adds up to, so the payer
 * wallet can pay it on stage. Any positive number up to the full-size total;
 * otherwise the default.
 */
export function demoBatchTotal(
  env: Readonly<Record<string, string | undefined>> = process.env,
): number {
  const n = Number(env.DEMO_BATCH_TOTAL_USDC);
  return Number.isFinite(n) && n > 0 && n <= SAMPLE_BATCH_FULL_TOTAL
    ? n
    : DEFAULT_DEMO_BATCH_TOTAL_USDC;
}

/** The seed a demo reset restores: the configured payer, and history at the batch's scale. */
export function demoSeed(
  env: Readonly<Record<string, string | undefined>> = process.env,
): DemoSeed {
  return {
    ...DEMO_SEED,
    org: { ...DEMO_SEED.org, payerAddress: configuredPayer(env) },
    payouts: demoPayoutHistory(demoScale(demoBatchTotal(env))),
  };
}
