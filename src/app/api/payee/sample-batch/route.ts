import { demoBatchCsv, demoScale } from '@/fixtures/payeeDemo';
import { json } from '@/server/http';
import { demoBatchTotal } from '@/server/payer';

export const dynamic = 'force-dynamic';

/**
 * The sample batch, scaled to DEMO_BATCH_TOTAL_USDC (D42) so its history and
 * its rows share one scale. Synthetic data; no passcode needed to read it.
 */
export function GET() {
  const cap = demoBatchTotal();
  return json({ csv: demoBatchCsv(demoScale(cap)), capUsdc: cap });
}
