import { DEMO_ORG, DEMO_PAYEES, demoPayoutHistory } from '@/fixtures/payeeDemo';
import { checkPayout } from '@/payee/payout';
import { payoutResultJson } from '@/payee/views';
import type { CheckResultJson } from '@/payee/views';
import { DEFAULT_RISK_CONFIG } from '@/risk/config';

/**
 * Checks sample-batch rows in this browser, for when the server can't be
 * reached or there is no presenter passcode (D45). Same policy code as the
 * server, against the demo's STARTING payees: it can't know about a payee who
 * verified, moved or was frozen since, and nothing is logged. So callers must
 * say so on screen, and must never offer to pay a row checked here.
 */
export function checkSampleRowsLocally(
  rows: readonly { key: string; name: string; address: string; amount: bigint }[],
  scale: number,
  now: number,
): { key: string; result: CheckResultJson }[] {
  const ctx = {
    org: DEMO_ORG,
    payees: DEMO_PAYEES,
    history: demoPayoutHistory(scale),
    config: DEFAULT_RISK_CONFIG,
    now,
  };
  return rows.map(({ key, name, address, amount }) => ({
    key,
    result: payoutResultJson(checkPayout({ name, address, amount }, ctx)),
  }));
}
