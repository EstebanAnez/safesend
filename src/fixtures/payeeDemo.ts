import { getAddress, keccak256, toHex } from 'viem';
import type { Address } from 'viem';
import type { Org, Payee } from '@/payee/types';

/**
 * The Payee Check demo organization. Every address is synthetic. "Seeded"
 * verifications have no signature behind them and are labelled as such in the
 * UI; live verifications on stage replace them with real signatures.
 */
const synth = (label: string): Address =>
  getAddress(`0x${keccak256(toHex(`safesend-payee-demo:${label}`)).slice(2, 42)}`);

/** Seeded verification time: 2026-11-30 15:00 UTC. */
const SEEDED_AT = 1_796_050_800;

export const DEMO_ORG: Org = {
  id: 'andes-imports',
  name: 'Andes Imports LLC',
  // Placeholder until the real payer wallet is configured (S13).
  payerAddress: synth('payer'),
};

const seeded = (id: string, name: string): Payee => ({
  id,
  orgId: DEMO_ORG.id,
  name,
  verified: { address: synth(id), verifiedAt: SEEDED_AT, method: 'seeded' },
  pendingChange: null,
  createdAt: SEEDED_AT,
});

export const DEMO_PAYEES: readonly Payee[] = [
  seeded('textiles-sucre', 'Textiles Sucre SRL'),
  seeded('cafe-yungas', 'Café Yungas'),
  seeded('daniela-quispe', 'Daniela Quispe (contractor)'),
  {
    id: 'logistica-oruro',
    orgId: DEMO_ORG.id,
    name: 'Logística Oruro',
    verified: null,
    pendingChange: null,
    createdAt: SEEDED_AT,
  },
];
