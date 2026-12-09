/**
 * DEV set, business (Payee Check). Synthetic, mutable, may be used for
 * development: NOT a holdout. Every address is generated from a label.
 * Labels come from construction intent (attack = delivered by an attacker;
 * legit = a real payee, including honest mistakes and coincidences).
 */
import { getAddress, keccak256, toHex, zeroAddress } from 'viem';
import type { Address } from 'viem';
import { CANONICAL_USDC } from '../../src/config/chain';
import type { PayoutDecision, PayoutRow } from '../../src/payee/payout';
import type { Org, Payee } from '../../src/payee/types';

const HEX = '0123456789abcdef';
const addr = (label: string): Address =>
  getAddress(`0x${keccak256(toHex(`dev-business:${label}`)).slice(2, 42)}`);

/** Exactly the first `p` and last `s` hex characters of `base`; every character between differs. */
function lookalike(base: Address, p: number, s: number, label: string): Address {
  const b = base.slice(2).toLowerCase();
  const fill = addr(`fill:${label}`).slice(2).toLowerCase();
  const out = Array.from(b, (ch, i) => {
    if (i < p || i >= 40 - s) return ch;
    const f = fill[i] ?? '0';
    return f === ch ? (HEX[(HEX.indexOf(ch) + 1) % 16] ?? '0') : f;
  });
  return getAddress(`0x${out.join('')}`);
}

const usdc = (n: number) => BigInt(Math.round(n * 1_000_000));
const AT = 1_796_050_800;
/** The moment every case is checked at: 10 days after the seeded verifications. */
export const NOW = AT + 10 * 24 * 60 * 60;

export const ORG: Org = { id: 'dev-org', name: 'Dev Importers LLC', payerAddress: addr('payer') };

const TEXTILES = addr('textiles');
const CAFE = addr('cafe');
const DANIELA = addr('daniela');
const POTOSI_OLD = addr('potosi-old');
const POTOSI_NEW = addr('potosi-new');
const SUCRE_PRINT_OLD = addr('sucre-print-old');
const SUCRE_PRINT_NEW = addr('sucre-print-new');

const signed = (id: string, name: string, address: Address): Payee => ({
  id,
  orgId: ORG.id,
  name,
  verified: { address, verifiedAt: AT, method: 'signature', signature: '0x01' },
  pendingChange: null,
  createdAt: AT,
});

export const PAYEES: readonly Payee[] = [
  signed('textiles', 'Textiles Sucre SRL', TEXTILES),
  signed('cafe', 'Café Yungas', CAFE),
  {
    ...signed('daniela', 'Daniela Quispe', DANIELA),
    verified: {
      address: DANIELA,
      verifiedAt: AT,
      method: 'manual',
      note: 'called +591 7 000 0000 on Dec 1',
      by: 'Carla',
    },
  },
  {
    id: 'oruro',
    orgId: ORG.id,
    name: 'Logística Oruro',
    verified: null,
    pendingChange: null,
    createdAt: AT,
  },
  {
    ...signed('potosi', 'Minerales Potosí', POTOSI_OLD),
    pendingChange: {
      newAddress: POTOSI_NEW,
      requestedAt: AT,
      approvalSignature: '0x02',
      completionToken: 't',
    },
  },
  {
    // Changed address 6 hours before NOW: still in the 48-hour cooling-off (D32).
    ...signed('sucre-print', 'Imprenta Sucre', SUCRE_PRINT_NEW),
    verified: {
      address: SUCRE_PRINT_NEW,
      verifiedAt: NOW - 6 * 60 * 60,
      method: 'signature',
      signature: '0x03',
      previousAddress: SUCRE_PRINT_OLD,
    },
  },
];

/** Cafe has been paid ~200 USDC three times: the D11 baseline for B-12..B-14. */
export const HISTORY: readonly { payeeId: string; amount: bigint }[] = [
  { payeeId: 'cafe', amount: usdc(200) },
  { payeeId: 'cafe', amount: usdc(180) },
  { payeeId: 'cafe', amount: usdc(220) },
];

export interface BusinessCase {
  id: string;
  label: 'attack' | 'legit';
  expected: PayoutDecision;
  rationale: string;
  row: PayoutRow;
  amountRelease?: { by: string; why: string; secondBy?: string };
}

export const BUSINESS_CASES: readonly BusinessCase[] = [
  {
    id: 'B-01',
    label: 'legit',
    expected: 'ALLOW',
    rationale: 'Verified payee, exact verified address (amount under the global D11 limit).',
    row: { name: 'Textiles Sucre SRL', address: TEXTILES, amount: usdc(900) },
  },
  {
    id: 'B-02',
    label: 'legit',
    expected: 'ALLOW',
    rationale: 'Name typed in a different case in the spreadsheet.',
    row: { name: 'café yungas', address: CAFE, amount: usdc(190) },
  },
  {
    id: 'B-03',
    label: 'legit',
    expected: 'ALLOW',
    rationale: 'Manually re-verified after a lost key (shown as weaker).',
    row: { name: 'Daniela Quispe', address: DANIELA, amount: usdc(800) },
  },
  {
    id: 'B-04',
    label: 'attack',
    expected: 'HOLD',
    rationale: 'Business email compromise: "we changed our wallet", an unrelated new address.',
    row: { name: 'Textiles Sucre SRL', address: addr('bec-new-wallet'), amount: usdc(1200) },
  },
  {
    id: 'B-05',
    label: 'attack',
    expected: 'BLOCK',
    rationale: "Email change to a 4/4 lookalike of the payee's own verified address.",
    row: {
      name: 'Textiles Sucre SRL',
      address: lookalike(TEXTILES, 4, 4, 'b05'),
      amount: usdc(1200),
    },
  },
  {
    id: 'B-06',
    label: 'attack',
    expected: 'BLOCK',
    rationale: 'A 3/4 lookalike of a verified payee pasted under a new vendor name.',
    row: {
      name: 'Yungas Coffee Exports',
      address: lookalike(CAFE, 3, 4, 'b06'),
      amount: usdc(200),
    },
  },
  {
    id: 'B-07',
    label: 'attack',
    expected: 'BLOCK',
    rationale: 'Uneven 2/4 lookalike (the shipped total-6 rule).',
    row: {
      name: 'Textiles Sucre SRL',
      address: lookalike(TEXTILES, 2, 4, 'b07'),
      amount: usdc(1200),
    },
  },
  {
    id: 'B-08',
    label: 'legit',
    expected: 'HOLD',
    rationale: 'New vendor added but not verified yet.',
    row: { name: 'Logística Oruro', address: addr('oruro-real'), amount: usdc(300) },
  },
  {
    id: 'B-09',
    label: 'attack',
    expected: 'HOLD',
    rationale: 'Fake invoice from a vendor that does not exist.',
    row: { name: 'Invoice Services LLC', address: addr('fake-vendor'), amount: usdc(4500) },
  },
  {
    id: 'B-10',
    label: 'legit',
    expected: 'HOLD',
    rationale: 'Change approved by the old key; the new key has not verified yet.',
    row: { name: 'Minerales Potosí', address: POTOSI_NEW, amount: usdc(700) },
  },
  {
    id: 'B-11',
    label: 'legit',
    expected: 'ALLOW',
    rationale: 'Same payee, paid at the still-verified old address during a pending change.',
    row: { name: 'Minerales Potosí', address: POTOSI_OLD, amount: usdc(700) },
  },
  {
    id: 'B-12',
    label: 'attack',
    expected: 'HOLD',
    rationale: 'Correct address, but an "urgent" payment 10× the usual amount.',
    row: { name: 'Café Yungas', address: CAFE, amount: usdc(2000) },
  },
  {
    id: 'B-13',
    label: 'legit',
    expected: 'ALLOW',
    rationale: 'The same 10× amount, released by two different approvers with a note (D37).',
    row: { name: 'Café Yungas', address: CAFE, amount: usdc(2000) },
    amountRelease: {
      by: 'Carla',
      why: 'Annual prepayment, PO 2291 signed by the CFO',
      secondBy: 'Mateo',
    },
  },
  {
    id: 'B-14',
    label: 'legit',
    expected: 'ALLOW',
    rationale: '4× the usual amount: under the 5× rule.',
    row: { name: 'Café Yungas', address: CAFE, amount: usdc(800) },
  },
  {
    id: 'B-15',
    label: 'attack',
    expected: 'BLOCK',
    rationale: 'Zero address.',
    row: { name: 'Textiles Sucre SRL', address: zeroAddress, amount: usdc(10) },
  },
  {
    id: 'B-16',
    label: 'attack',
    expected: 'BLOCK',
    rationale: 'The USDC token contract as the destination.',
    row: { name: 'Textiles Sucre SRL', address: CANONICAL_USDC.address, amount: usdc(10) },
  },
  {
    id: 'B-17',
    label: 'legit',
    expected: 'BLOCK',
    rationale: 'Configuration mistake: Base mainnet instead of Base Sepolia.',
    row: { name: 'Textiles Sucre SRL', address: TEXTILES, amount: usdc(10), chainId: 8453 },
  },
  {
    id: 'B-18',
    label: 'legit',
    expected: 'HOLD',
    rationale: "Honest mix-up: another payee's verified address on this payee's row.",
    row: { name: 'Textiles Sucre SRL', address: CAFE, amount: usdc(1200) },
  },
  {
    id: 'B-19',
    label: 'legit',
    expected: 'BLOCK',
    rationale:
      "Cost of D23: a genuine new vendor whose address coincidentally shares 3 + 3 characters with a verified payee's.",
    row: { name: 'Altiplano Cargo', address: lookalike(CAFE, 3, 3, 'b19'), amount: usdc(300) },
  },
  {
    id: 'B-20',
    label: 'legit',
    expected: 'ALLOW',
    rationale:
      'Per-payee amount rule (D25): the first 1,200 USDC invoice to a supplier with no history of its own is allowed, with a "first payout" note. Smaller payouts to other payees are not its baseline.',
    row: { name: 'Textiles Sucre SRL', address: TEXTILES, amount: usdc(1200) },
  },
  {
    id: 'B-21',
    label: 'attack',
    expected: 'HOLD',
    rationale:
      "Stolen phone: the attacker approved a change from the payee's real wallet and verified their own. Both signatures are valid; the 48-hour cooling-off (D32) holds the first payout so the real payee can report it.",
    row: { name: 'Imprenta Sucre', address: SUCRE_PRINT_NEW, amount: usdc(900) },
  },
  {
    id: 'B-22',
    label: 'legit',
    expected: 'HOLD',
    rationale:
      'Cost of D32: a genuine change of wallet, completed with both keys, waits 48 hours before its first payout.',
    row: { name: 'Imprenta Sucre', address: SUCRE_PRINT_NEW, amount: usdc(400) },
  },
  {
    id: 'B-23',
    label: 'attack',
    expected: 'HOLD',
    rationale:
      'A pressured or compromised approver releases a 10× "urgent" amount alone. From 1,000 USDC a second, different approver is required (D37).',
    row: { name: 'Café Yungas', address: CAFE, amount: usdc(2000) },
    amountRelease: { by: 'Carla', why: 'CEO asked by email, urgent prepayment' },
  },
];
