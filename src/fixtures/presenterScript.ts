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

/** The demo must finish UNDER this. The targets are estimates until it has been rehearsed. */
export const DEMO_BUDGET_SECONDS = 3 * 60 + 15;

/** Run these before going on stage (the command is in scripts/presenter.ts). */
export const PRESENTER_PREP: readonly string[] = [
  'From the terminal: npm run presenter -- reset',
  'On good Wi-Fi, on the device that will show the demo: tap “Save the stage pages” below.',
  'Open Payouts in the tab you’ll show, scroll to the bottom and type the presenter passcode. It’s kept for that tab only.',
  'In that same tab, walk the six steps once. Then reset again and go back to the homepage.',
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
    id: 'paste-check',
    title: 'Paste an address',
    href: '/',
    doThis: [
      'Start on the homepage, at “Paste any address”. Tap “A lookalike”.',
      'Point at “Do not send”, then at the middle of the two addresses.',
      'Tap “Use Textiles Sucre SRL’s verified address instead”.',
    ],
    say: [
      'Stablecoin payouts can’t be reversed, so the address has to be right before you send.',
      'This one looks like our supplier’s: same start, same end. The middle is different, and nobody reads the middle.',
      'SafeSend does. Do not send, and one tap puts in the real address.',
    ],
    targetSeconds: 35,
    fallback: ['This runs in the browser, so it works with no connection.'],
  },
  {
    id: 'batch',
    title: 'Check the payout batch',
    href: '/business/payouts',
    doThis: [
      'In the same tab, tap “Try the payout check” at the top of the homepage.',
      'Tap “Load the sample batch”, then “Check 8 rows”.',
      'Point at the totals: 3 Verified payee, 4 Needs approval, 1 Do not send.',
    ],
    say: [
      'Now the same check on a whole payment run, before any money moves.',
      'Eight payouts. Three go to verified payees, four need a person, and one must not be sent.',
      'Every row says why, in plain words.',
    ],
    targetSeconds: 35,
    fallback: [
      'If the server doesn’t answer, the page checks the sample batch in the browser and says so. Read that line out loud and carry on.',
    ],
  },
  {
    id: 'block',
    title: 'The blocked row',
    href: '/business/payouts',
    doThis: [
      'Scroll to the red Textiles Sucre row. It’s already open.',
      'Point at “Same start and end. Different middle.” and at “A block can’t be released.”',
      'Click “Send to Textiles Sucre SRL instead”.',
    ],
    say: [
      'This invoice came with an address that copies our supplier’s first and last characters.',
      'There’s no override here. Nobody can approve it because they’re in a hurry.',
      'But there is a way forward: one click pays the supplier at the address they verified.',
    ],
    targetSeconds: 35,
  },
  {
    id: 'email',
    title: 'The “new wallet” email',
    href: '/business/payouts',
    doThis: [
      'Scroll to the Café Yungas row marked “We updated our wallet” and click “Why?”.',
      'Point at “An email can’t change this.”',
    ],
    say: [
      'This is the attack finance teams really get: an email that says “we changed our wallet”.',
      'An email can say that, but it can’t produce a signature from the vendor’s previously verified address. SafeSend requires that signature for any address change.',
    ],
    targetSeconds: 35,
  },
  {
    id: 'audit',
    title: 'The audit log',
    href: '/business/audit',
    doThis: ['Open Audit from the header.', 'Point at the checks you just ran, at the top.'],
    say: ['Every decision is logged with its reasons, so you can show an auditor why you paid.'],
    targetSeconds: 15,
    fallback: [
      'If it says the audit log didn’t load, say that it lives on the server and the Wi-Fi is down. Don’t wait for it.',
    ],
  },
  {
    id: 'close',
    title: 'Close honestly',
    href: '/business/audit',
    doThis: ['Stay where you are.'],
    say: [
      'This is a testnet prototype on Base Sepolia. Every evaluation number is synthetic.',
      'It helps a finance team catch a wrong address before it sends. It doesn’t stop every scam.',
    ],
    targetSeconds: 20,
  },
];

/**
 * Not part of the timed demo: for questions, or extra time. Verifying and paying
 * need a phone, a wallet and a good connection, so the timed demo doesn't rely on them.
 */
export const PRESENTER_QA: readonly Omit<PresenterStep, 'targetSeconds'>[] = [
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
  },
  {
    id: 'stolen-phone',
    title: 'If the phone was stolen',
    href: '/business/payouts',
    doThis: [
      'First, from the terminal: npm run presenter -- stage-cooling-off. Keep the new address it prints.',
      'Add a row for Salar Components SRL at the new address the stage command printed, and check it: Needs approval, with the exact time it becomes payable.',
      'On Payees, open Messages for Salar Components SRL and scan the QR code with the phone.',
      'On the phone, tap “No, this wasn’t me”. Back on Payees, it shows “Payouts frozen”.',
    ],
    say: [
      'An email alone can’t change the address. A thief holding the supplier’s real phone could, though.',
      'So a new address waits 48 hours, and the supplier is asked “was this you?”. One tap freezes every payout to them until the business calls.',
    ],
  },
  {
    id: 'pay',
    title: 'Pay the allowed rows, onchain',
    href: '/business/payouts',
    doThis: [
      'Connect the payer wallet and click “Pay N rows”. Only the allowed rows are in it.',
      'Approve in the wallet, then open the payment on the block explorer.',
    ],
    say: [
      'Only the rows that passed get paid, and every row is checked again right before the wallet signs.',
      'That’s a real testnet USDC payment on Base Sepolia.',
    ],
    fallback: [
      'If the wallet or the network stalls, don’t wait: open the rehearsal payment instead and say it was made at rehearsal.',
    ],
  },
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
    doThis: ['Show the totals and the reasons checks were held or blocked.'],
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
    id: 'api',
    title: 'The API',
    href: '/business/api',
    doThis: ['Show the request and the answer.'],
    say: ['Any payout tool can ask the same question before it sends, through one API call.'],
  },
];

export const PRESENTER_TARGET_SECONDS = PRESENTER_STEPS.reduce((t, s) => t + s.targetSeconds, 0);

/** When a step starts and ends, in seconds from the beginning of the demo. */
export function stepWindow(index: number): { start: number; end: number } {
  const start = PRESENTER_STEPS.slice(0, index).reduce((t, s) => t + s.targetSeconds, 0);
  return { start, end: start + (PRESENTER_STEPS[index]?.targetSeconds ?? 0) };
}

/** Keeps a step index inside the script. */
export function clampStep(index: number): number {
  return Math.min(Math.max(0, Math.trunc(index)), PRESENTER_STEPS.length - 1);
}

/** "m:ss" for the rehearsal timer. */
export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
