import { BUSINESS_CASES, HISTORY, NOW, ORG, PAYEES } from '../eval/dev/business-cases';
import { checkPayout } from '../src/payee/payout';
import type { PayoutDecision } from '../src/payee/payout';
import { DEFAULT_RISK_CONFIG } from '../src/risk/config';

export interface BusinessRun {
  id: string;
  label: 'attack' | 'legit';
  expected: PayoutDecision;
  actual: PayoutDecision;
  rationale: string;
}

export function runBusinessDev(): BusinessRun[] {
  return BUSINESS_CASES.map((c) => ({
    id: c.id,
    label: c.label,
    expected: c.expected,
    rationale: c.rationale,
    actual: checkPayout(c.row, {
      org: ORG,
      payees: PAYEES,
      history: HISTORY,
      config: DEFAULT_RISK_CONFIG,
      now: NOW,
      ...(c.amountRelease ? { amountRelease: c.amountRelease } : {}),
    }).decision,
  }));
}

/** Markdown lines for `npm run eval`. Counts only: a dev set this small supports no rates. */
export function businessReport(runs: readonly BusinessRun[]): string[] {
  const count = (label: 'attack' | 'legit', d: PayoutDecision) =>
    runs.filter((r) => r.label === label && r.actual === d).length;
  const mismatches = runs.filter((r) => r.actual !== r.expected);
  return [
    '',
    '## Dev set, business (Payee Check) (SYNTHETIC, dev only: not a holdout)',
    '',
    `Shipped rule, ${runs.length} cases. Raw counts only; this set is too small and too shaped by the builder for rates.`,
    '',
    '| Label | ALLOW | HOLD | BLOCK |',
    '| --- | --- | --- | --- |',
    `| attack (${runs.filter((r) => r.label === 'attack').length}) | ${count('attack', 'ALLOW')} | ${count('attack', 'HOLD')} | ${count('attack', 'BLOCK')} |`,
    `| legit (${runs.filter((r) => r.label === 'legit').length}) | ${count('legit', 'ALLOW')} | ${count('legit', 'HOLD')} | ${count('legit', 'BLOCK')} |`,
    '',
    mismatches.length === 0
      ? 'Every case got its expected decision.'
      : `Unexpected decisions: ${mismatches.map((m) => `${m.id} (expected ${m.expected}, got ${m.actual})`).join('; ')}.`,
    '',
    '| Case | Label | Expected | Actual | Rationale |',
    '| --- | --- | --- | --- | --- |',
    ...runs.map((r) => `| ${r.id} | ${r.label} | ${r.expected} | ${r.actual} | ${r.rationale} |`),
  ];
}
