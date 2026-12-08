import type { Address } from 'viem';
import { DEMO_SEED } from '@/fixtures/payeeDemo';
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

/** The seed a demo reset restores, with the configured payer. */
export function demoSeed(
  env: Readonly<Record<string, string | undefined>> = process.env,
): DemoSeed {
  return { ...DEMO_SEED, org: { ...DEMO_SEED.org, payerAddress: configuredPayer(env) } };
}
