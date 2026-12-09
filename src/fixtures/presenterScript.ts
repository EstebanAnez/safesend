/**
 * The stage demo's talk track (D40): what to open, what to click and what to
 * say, one step at a time. Pure data, so tests can check every link points at
 * a real page and every claim matches the README's sourced numbers.
 */

import type { Hex } from 'viem';
import { EXPLORER_BASE_URL } from '@/config/chain';

export interface PresenterStep {
  id: string;
  title: string;
  /** The page to open for this step, in a second tab or on the projector. */
  href: string;
  /** What to click, in order. */
  doThis: readonly string[];
  /** The talk track: short sentences to say out loud. */
  say: readonly string[];
  /** Rehearsal target for this step, in seconds. */
  targetSeconds: number;
  /** What to do instead if the live part fails on stage. */
  fallback?: readonly string[];
}

/**
 * The whole talk is 6:00 and the slides take 2:00, so the demo can't run past
 * 4:00. The steps below add up to 3:50. Everything else lives in PRESENTER_QA.
 */
export const DEMO_BUDGET_SECONDS = 6 * 60 - 2 * 60;

/** Run these before going on stage, from the terminal (see scripts/presenter.ts). */
export const PRESENTER_PREP: readonly string[] = [
  'npm run presenter -- reset',
  'npm run presenter -- stage-cooling-off',
  'Keep the new address it prints: you paste it into a payout row in step 3.',
  'Have the phone on the vendor’s wallet, and the payer wallet funded with testnet USDC.',
];

/**
 * A payment made at rehearsal, shown if the live payment stalls on stage.
 * Set it after the rehearsal run; until then the presenter page says none is
 * recorded rather than pointing at a made-up hash.
 */
export const REHEARSAL_TX_HASH: Hex | null = null;

export function rehearsalTxUrl(hash: Hex | null = REHEARSAL_TX_HASH): string | null {
  return hash ? `${EXPLORER_BASE_URL}/tx/${hash}` : null;
}

export const PRESENTER_STEPS: readonly PresenterStep[] = [
  {
    id: 'verify',
    title: 'Verify the phone vendor',
    href: '/business',
    doThis: [
      'Add a payee for the vendor and scan the verification QR code with the phone.',
      'On the phone, connect the wallet and sign. It’s a free message, not a transaction.',
      'Back on Payees, the vendor shows Verified.',
    ],
    say: [
      'Stablecoin payouts can’t be reversed, so the address has to be right before you send.',
      'The vendor proves the wallet is theirs by signing a message with it. No gas, nothing onchain.',
      'From now on, SafeSend knows the exact address this vendor verified.',
    ],
    targetSeconds: 60,
  },
  {
    id: 'batch',
    title: 'A lookalike in the batch',
    href: '/business/payouts',
    doThis: [
      'Load the sample batch and check it.',
      'Open “Why?” on the blocked Textiles Sucre row: same start and end, different middle.',
      'Click “Pay Textiles Sucre SRL at their verified address instead”.',
    ],
    say: [
      'Every row gets a decision, with the reason in plain words.',
      'This address copies the first and last characters people check. It says Do not send, and that has no override.',
      'The fix is one click: pay the real supplier at the address they verified.',
    ],
    targetSeconds: 50,
  },
  {
    id: 'stolen-phone',
    title: 'If the phone was stolen',
    href: '/business/payouts',
    doThis: [
      'Add a row for Salar Components SRL at the new address the stage command printed, and check it: Needs approval, with the exact time it becomes payable.',
      'On Payees, open Messages for Salar Components SRL and scan the QR code with the phone.',
      'On the phone, tap “No, this wasn’t me”. Back on Payees, it shows “Payouts frozen”.',
    ],
    say: [
      'An email alone can’t change the address. A thief holding the supplier’s real phone could, though.',
      'So a new address waits 48 hours, and the supplier is asked “was this you?”. One tap freezes every payout to them until the business calls.',
    ],
    targetSeconds: 50,
  },
  {
    id: 'pay',
    title: 'Pay the allowed rows',
    href: '/business/payouts',
    doThis: [
      'Connect the payer wallet (MetaMask or Coinbase Wallet). The page says how many approvals it will ask for. Click “Pay N rows”: only the allowed rows are in it.',
      'Approve in the wallet, then open the payment on the block explorer.',
    ],
    say: [
      'Only the rows that passed get paid, and every row is checked again right before the wallet signs.',
      'That’s a real testnet USDC payment on Base Sepolia.',
    ],
    targetSeconds: 50,
    fallback: [
      'If the wallet or the network stalls, don’t wait: open the rehearsal payment instead and say it was made at rehearsal.',
    ],
  },
  {
    id: 'close',
    title: 'Close honestly',
    href: '/business',
    doThis: ['Stay on Payees.'],
    say: [
      'This is a testnet prototype on Base Sepolia. Every evaluation number is synthetic.',
      'It helps a finance team catch a wrong address before it sends. It doesn’t stop every scam.',
    ],
    targetSeconds: 20,
  },
];

/** Shown only if someone asks: not part of the timed demo. */
export const PRESENTER_QA: readonly Omit<PresenterStep, 'targetSeconds' | 'fallback'>[] = [
  {
    id: 'scan',
    title: 'Scan a real wallet',
    href: '/business/scan',
    doThis: ['Paste any Base Sepolia wallet address and scan it.'],
    say: [
      'The same engine, on a real wallet’s history read from the blockchain.',
      'It shows who the wallet really paid, and which entries look planted.',
    ],
  },
  {
    id: 'dashboard',
    title: 'The risk dashboard',
    href: '/business/insights',
    doThis: ['Show the totals and the reasons checks were stopped.'],
    say: [
      'A risk team sees which rule fires most, from the audit log.',
      'These are this demo’s own decisions, not money saved.',
    ],
  },
  {
    id: 'two-person',
    title: 'Two-person release',
    href: '/business/payouts',
    doThis: [
      'The sample batch is scaled below 1,000 USDC, so add a row by hand: Café Yungas at their verified address, 2,400 USDC. Check it.',
      'Release it with an approver’s name and a reason, then a second, different name. Don’t pay it: the payer can’t cover it.',
    ],
    say: [
      'Right address, but far above this supplier’s usual payment. Only the amount can be released.',
      'From 1,000 USDC it needs two approvers. Two different names, both logged. This demo doesn’t check who typed them; a real deployment would tie each approval to a signed-in person.',
    ],
  },
  {
    id: 'eas',
    title: 'Publish a verification onchain',
    href: '/business',
    doThis: ['On a verified payee, open “Publish onchain” and read the panel.'],
    say: [
      'A verification can be published as an attestation on Base Sepolia, so other tools can read it.',
      'It’s public and permanent: it links the payer wallet to the payee wallet, and revoking doesn’t erase it. No names go onchain, only a salted reference only SafeSend can match.',
    ],
  },
  {
    id: 'audit',
    title: 'Audit log and API',
    href: '/business/audit',
    doThis: ['Show the audit log, then the API page.'],
    say: [
      'Every verification, change, decision and release is logged with the engine version, and exports to CSV.',
      'Any payout tool can ask the same question before it sends, through one API call.',
    ],
  },
];

export const PRESENTER_TARGET_SECONDS = PRESENTER_STEPS.reduce((t, s) => t + s.targetSeconds, 0);

/** Keeps a step index inside the script. */
export function clampStep(index: number): number {
  return Math.min(Math.max(0, Math.trunc(index)), PRESENTER_STEPS.length - 1);
}

/** "m:ss" for the rehearsal timer. */
export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
