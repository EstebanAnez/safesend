import { DEMO_ORG } from '@/fixtures/payeeDemo';
import { parseUsdcAmount } from '@/lib/amount';
import { error, json, nowSeconds, readJsonObject, requireAdmin, str } from '@/server/http';
import { checkRows, recordRelease } from '@/server/payoutService';
import type { BatchRowInput } from '@/server/payoutService';
import { getPayeeStore } from '@/server/store';

export const dynamic = 'force-dynamic';

const MAX_ROWS = 500;

/**
 * Check a payout batch (payer, passcode). A row may carry an amount release:
 * it must say who and why, and is written to the audit log before the check.
 */
export async function POST(request: Request) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  const body = await readJsonObject(request);
  if (!body || !Array.isArray(body.rows)) return error(400, 'Expected { rows: [...] }.');
  if (body.rows.length === 0 || body.rows.length > MAX_ROWS) {
    return error(400, `Send between 1 and ${MAX_ROWS} rows.`);
  }
  const store = await getPayeeStore();
  const now = nowSeconds();
  const rows: BatchRowInput[] = [];
  for (const [i, raw] of (body.rows as unknown[]).entries()) {
    const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    const amount = parseUsdcAmount(str(r.amount));
    if (!amount.ok) return error(400, `Row ${i + 1}: the amount is not a valid USDC amount.`);
    const row: BatchRowInput = {
      key: str(r.key) || String(i),
      name: str(r.name),
      address: str(r.address),
      amount: amount.value,
      memo: str(r.memo),
    };
    const release = r.amountRelease as Record<string, unknown> | undefined;
    if (release) {
      const logged = await recordRelease(store, {
        orgId: DEMO_ORG.id,
        name: row.name ?? '',
        address: row.address,
        amount: row.amount,
        by: str(release.by),
        why: str(release.why),
        now,
      });
      if (!logged.ok) return error(400, logged.message);
      row.amountRelease = { by: str(release.by).trim(), why: str(release.why).trim() };
    }
    rows.push(row);
  }
  const results = await checkRows(store, { orgId: DEMO_ORG.id, rows, source: 'dashboard', now });
  return results ? json({ results }) : error(404, 'Demo organization not found.');
}
