/**
 * The stage demo's talk track (D40): what to open, what to click and what to
 * say, one step at a time. Pure data, so tests can check every link points at
 * a real page and every claim matches the README's sourced numbers.
 */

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
}

export const PRESENTER_STEPS: readonly PresenterStep[] = [
  {
    id: 'problem',
    title: 'The problem',
    href: '/business',
    doThis: ['Open the Payees page and reset the demo so it starts clean.'],
    say: [
      'Stablecoin payouts can’t be reversed, and checking the address is on the business.',
      'Researchers counted about 270 million address-poisoning attacks, with at least $83.8 million lost.',
      'And a “we changed our wallet” email looks exactly like a real change.',
    ],
    targetSeconds: 40,
  },
  {
    id: 'verify',
    title: 'Verify a payee once',
    href: '/business',
    doThis: [
      'Add a payee and open their verification link (or scan the QR code with a phone).',
      'Connect a wallet and sign. It’s a free message, not a transaction.',
      'Back on the dashboard, the payee turns Verified.',
    ],
    say: [
      'The supplier proves the wallet is theirs by signing a message with it.',
      'From now on, SafeSend knows the exact address this supplier verified.',
    ],
    targetSeconds: 75,
  },
  {
    id: 'batch',
    title: 'Check a payout batch',
    href: '/business/payouts',
    doThis: ['Load the sample batch.', 'Check all 8 rows.'],
    say: [
      'Every row gets Allow, Hold or Block, with the reason in plain words.',
      'Allow means the verified supplier at exactly the address they verified.',
    ],
    targetSeconds: 40,
  },
  {
    id: 'email',
    title: 'The “we updated our wallet” email',
    href: '/business/payouts',
    doThis: ['Open “Why?” on the Café Yungas row with the emailed wallet.'],
    say: [
      'This address came from an email. It isn’t the one Café Yungas verified, so it’s held.',
      'An email can say “we changed our wallet”, but it can’t produce a signature from the verified wallet. SafeSend requires that signature for any change.',
    ],
    targetSeconds: 45,
  },
  {
    id: 'lookalike',
    title: 'The lookalike',
    href: '/business/payouts',
    doThis: [
      'Open “Why?” on the blocked Textiles Sucre row.',
      'Point at the character comparison: same start and end, different middle.',
      'Click “Pay Textiles Sucre SRL at their verified address instead”.',
    ],
    say: [
      'This address copies the first and last characters people check.',
      'A block has no override. The fix is one click: pay the real supplier.',
    ],
    targetSeconds: 60,
  },
  {
    id: 'amount',
    title: 'An unusual amount',
    href: '/business/payouts',
    doThis: [
      'Open “Why?” on the 2,400 USDC “URGENT prepayment” row.',
      'Release it with an approver’s name and a reason. It stays on Hold.',
      'Enter a different person as the second approver. Now it’s Allow.',
    ],
    say: [
      'Right address, but about ten times this supplier’s usual payment.',
      'Only the amount can be released. From 1,000 USDC it needs two approvers: two different names, both logged. This demo doesn’t check who typed them; a real deployment would tie each approval to a signed-in person.',
    ],
    targetSeconds: 50,
  },
  {
    id: 'change',
    title: 'A real address change',
    href: '/business',
    doThis: [
      'On a verified payee, click “Change address” and open the link.',
      'The old wallet approves the new address, then the new wallet signs.',
    ],
    say: [
      'A genuine change needs both keys: the old wallet approves, the new one verifies.',
      'A lost wallet has a manual path, and it’s always shown as weaker.',
    ],
    targetSeconds: 50,
  },
  {
    id: 'stolen-phone',
    title: 'If the phone was stolen',
    href: '/business',
    doThis: [
      'On Payouts, check a payment to the payee’s new address: it’s Hold, cooling off for 48 hours.',
      'Back on Payees, open Messages, follow the “Was this you?” link and tap “No, this wasn’t me”.',
      'The payee shows “Payouts frozen”.',
    ],
    say: [
      'An email alone can’t change the address. A thief holding the supplier’s real phone could, though.',
      'So a new address waits 48 hours, and the supplier is asked “was this you?”. One tap freezes every payout until the business calls them.',
    ],
    targetSeconds: 70,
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
    targetSeconds: 40,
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
    targetSeconds: 25,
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
    targetSeconds: 35,
  },
  {
    id: 'close',
    title: 'Close honestly',
    href: '/business',
    doThis: ['Stay on the dashboard.'],
    say: [
      'This is a testnet prototype on Base Sepolia. Every evaluation number is synthetic.',
      'It helps a finance team catch a wrong address before it sends. It doesn’t stop every scam.',
    ],
    targetSeconds: 30,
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
