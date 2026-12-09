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
const HISTORY_FULL: readonly [payeeId: string, usdc: number][] = [
  ['cafe-yungas', 240],
  ['cafe-yungas', 255],
  ['cafe-yungas', 260],
];

/**
 * Amounts are scaled for the deployed demo so the payer wallet can actually
 * pay the batch (D42). Rounded DOWN to cents, so a scaled batch never exceeds
 * its cap; never below 0.01.
 */
const scaled = (n: number, scale: number) => Math.max(0.01, Math.floor(n * scale * 100) / 100);

/** Past payouts at a given scale: 1 is full size; the batch and its history share one scale. */
export function demoPayoutHistory(scale = 1): { payeeId: string; amount: bigint }[] {
  return HISTORY_FULL.map(([payeeId, n]) => ({ payeeId, amount: usdc(scaled(n, scale)) }));
}

export const DEMO_PAYOUT_HISTORY: readonly { payeeId: string; amount: bigint }[] =
  demoPayoutHistory();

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

/** The sample batch at full size: every outcome in 8 rows (S12). */
const SAMPLE_BATCH_FULL = (): [name: string, address: string, usdc: number, memo: string][] => [
  ['Textiles Sucre SRL', verifiedAddress('textiles-sucre'), 1200, 'INV-1041'],
  ['Café Yungas', verifiedAddress('cafe-yungas'), 260, 'INV-2208'],
  ['Daniela Quispe (contractor)', verifiedAddress('daniela-quispe'), 800, 'November design work'],
  ['Café Yungas', verifiedAddress('cafe-yungas'), 2400, 'URGENT prepayment (requested by phone)'],
  [
    'Textiles Sucre SRL',
    DEMO_ATTACK.textilesLookalike,
    1200,
    'INV-1041 (address from email of Dec 6)',
  ],
  ['Café Yungas', DEMO_ATTACK.cafeEmailedWallet, 260, '"We updated our wallet" email'],
  ['Logística Oruro', synth('oruro-real'), 450, 'Freight, first invoice'],
  ['Andes Freight Co', synth('unknown-vendor'), 3100, 'Invoice from a new sender'],
];

/** 9,670 USDC: the full-size sample batch's total. */
export const SAMPLE_BATCH_FULL_TOTAL = SAMPLE_BATCH_FULL().reduce((s, r) => s + r[2], 0);

/** Default cap for the sample batch: what a lightly funded testnet payer can pay (D42). */
export const DEFAULT_DEMO_BATCH_TOTAL_USDC = 24;

/** The scale that brings the sample batch's total to at most `totalUsdc`. */
export function demoScale(totalUsdc: number): number {
  return totalUsdc / SAMPLE_BATCH_FULL_TOTAL;
}

const amountText = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2));

/**
 * The sample batch as CSV. Scaled, every amount keeps its ratio to the
 * history above, so each row gets the same decision at any scale.
 */
export function demoBatchCsv(scale = 1): string {
  const rows = SAMPLE_BATCH_FULL().map(([name, address, n, memo]) => [
    name,
    address,
    amountText(scale === 1 ? n : scaled(n, scale)),
    memo,
  ]);
  return ['name,address,amount,memo', ...rows.map((r) => r.map(csvCell).join(','))].join('\n');
}

function csvCell(v: string): string {
  return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}
