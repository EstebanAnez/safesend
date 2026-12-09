import { DEMO_ATTACK, DEMO_ORG, DEMO_PAYEES, verifiedAddress } from '@/fixtures/payeeDemo';
import { formatUsdc } from '@/lib/amount';
import { checkAddress } from '@/payee/addressCheck';
import { checkPayout } from '@/payee/payout';
import type { PayoutDecision, PayoutResult } from '@/payee/payout';
import { DEFAULT_RISK_CONFIG } from '@/risk/config';

/** The demo payee list, checked in the browser: nothing is fetched, signed or sent. */
const context = () => ({
  org: DEMO_ORG,
  payees: DEMO_PAYEES,
  history: [],
  config: DEFAULT_RISK_CONFIG,
  now: Math.floor(Date.now() / 1000),
});

export const checkDemoAddress = (address: string): PayoutResult => checkAddress(address, context());

/** One-tap addresses: nobody scanning a QR code has one to paste. */
export const EXAMPLES = [
  { label: 'A lookalike', address: DEMO_ATTACK.textilesLookalike },
  { label: 'A verified payee', address: verifiedAddress('textiles-sucre') },
  { label: 'An unknown address', address: DEMO_ATTACK.cafeEmailedWallet },
] as const;

export interface HeroRow {
  payeeId: string;
  name: string;
  amount: string;
  note: string;
  decision: PayoutDecision;
}

const row = (payeeId: string, address: string, usdc: number, note: string): HeroRow => {
  const amount = BigInt(usdc) * 1_000_000n;
  const { decision, payee } = checkPayout({ payeeId, address, amount }, context());
  return { payeeId, name: payee?.name ?? payeeId, amount: formatUsdc(amount), note, decision };
};

/** The hero's three payouts. The decisions come from the real policy, not from this file. */
export const heroRows = (): HeroRow[] => [
  row('daniela-quispe', verifiedAddress('daniela-quispe'), 800, 'The address they verified'),
  row('cafe-yungas', DEMO_ATTACK.cafeEmailedWallet, 260, 'A new address, from an email'),
  row('textiles-sucre', DEMO_ATTACK.textilesLookalike, 1200, 'A lookalike address'),
];
