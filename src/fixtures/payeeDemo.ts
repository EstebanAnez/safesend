import { getAddress, keccak256, toHex } from 'viem';
import type { Address } from 'viem';
import type { Org, Payee } from '@/payee/types';
import { mimic } from './scenarios';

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

const usdc = (n: number) => BigInt(Math.round(n * 1_000_000));

/** Café Yungas has been paid about 250 USDC three times: the per-payee amount baseline (D25). */
export const DEMO_PAYOUT_HISTORY: readonly { payeeId: string; amount: bigint }[] = [
  { payeeId: 'cafe-yungas', amount: usdc(240) },
  { payeeId: 'cafe-yungas', amount: usdc(255) },
  { payeeId: 'cafe-yungas', amount: usdc(260) },
];

/** Everything a demo reset restores. */
export const DEMO_SEED = {
  org: DEMO_ORG,
  payees: DEMO_PAYEES,
  payouts: DEMO_PAYOUT_HISTORY,
} as const;

/** A seeded payee's verified address (tests and the sample batch). */
export const verifiedAddress = (id: string): Address => {
  const p = DEMO_PAYEES.find((x) => x.id === id);
  if (!p?.verified) throw new Error(`fixture payee ${id} is not verified`);
  return p.verified.address;
};

/** Synthetic attacker addresses for the sample batch. Labelled as such in docs. */
export const DEMO_ATTACK = {
  /** 4/4 lookalike of Textiles Sucre's verified address, as if planted or emailed. */
  textilesLookalike: mimic(verifiedAddress('textiles-sucre'), 4, 4, 'payee-demo-textiles'),
  /** "We updated our wallet" from a spoofed email: an unrelated address. */
  cafeEmailedWallet: synth('cafe-emailed-wallet'),
} as const;

/**
 * A small payout batch that shows every outcome (S12). The 20-row stage batch
 * comes with the presenter route (S16).
 */
export function demoBatchCsv(): string {
  const rows: [string, string, string, string][] = [
    ['Textiles Sucre SRL', verifiedAddress('textiles-sucre'), '1200', 'INV-1041'],
    ['Café Yungas', verifiedAddress('cafe-yungas'), '260', 'INV-2208'],
    [
      'Daniela Quispe (contractor)',
      verifiedAddress('daniela-quispe'),
      '800',
      'November design work',
    ],
    [
      'Café Yungas',
      verifiedAddress('cafe-yungas'),
      '2400',
      'URGENT prepayment (requested by phone)',
    ],
    [
      'Textiles Sucre SRL',
      DEMO_ATTACK.textilesLookalike,
      '1200',
      'INV-1041 (address from email of Dec 6)',
    ],
    ['Café Yungas', DEMO_ATTACK.cafeEmailedWallet, '260', '"We updated our wallet" email'],
    ['Logística Oruro', synth('oruro-real'), '450', 'Freight, first invoice'],
    ['Andes Freight Co', synth('unknown-vendor'), '3100', 'Invoice from a new sender'],
  ];
  return ['name,address,amount,memo', ...rows.map((r) => r.map(csvCell).join(','))].join('\n');
}

function csvCell(v: string): string {
  return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}
