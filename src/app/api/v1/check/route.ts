import { DEMO_ORG } from '@/fixtures/payeeDemo';
import { parseUsdcAmount } from '@/lib/amount';
import { error, json, limitVendor, nowSeconds, readJsonObject, str } from '@/server/http';
import { checkRows } from '@/server/payoutService';
import { getPayeeStore } from '@/server/store';

export const dynamic = 'force-dynamic';

/**
 * Rail-neutral payout check (D29). Any payout platform can call this before
 * it sends: POST { orgId, payeeId | name, address, amount } with amount in
 * USDC (a string like "1200.50"). Read-only: it never accepts a release.
 */
export async function POST(request: Request) {
  const limited = limitVendor(request);
  if (limited) return limited;
  const body = await readJsonObject(request);
  if (!body)
    return error(400, 'Expected a JSON body: { orgId, payeeId or name, address, amount }.');
  if (str(body.orgId) !== DEMO_ORG.id)
    return error(404, `Unknown orgId. The demo organization is "${DEMO_ORG.id}".`);
  const amountText = typeof body.amount === 'number' ? String(body.amount) : str(body.amount);
  const amount = parseUsdcAmount(amountText);
  if (!amount.ok)
    return error(400, 'amount must be a positive USDC amount, for example "1200.50".');
  if (!str(body.payeeId) && !str(body.name)) return error(400, 'Send payeeId or name.');

  const results = await checkRows(await getPayeeStore(), {
    orgId: DEMO_ORG.id,
    rows: [
      {
        key: 'api',
        address: str(body.address),
        amount: amount.value,
        ...(str(body.payeeId) ? { payeeId: str(body.payeeId) } : { name: str(body.name) }),
      },
    ],
    source: 'api',
    now: nowSeconds(),
  });
  const r = results?.[0]?.result;
  if (!r) return error(404, 'Demo organization not found.');
  return json({
    decision: r.decision,
    reasons: r.reasons.map(({ code, severity, title, explanation }) => ({
      code,
      severity,
      title,
      explanation,
    })),
    payee: r.payee,
    verifiedAddress: r.verifiedAddress,
    verifiedAt: r.verifiedAt,
    verificationMethod: r.verificationMethod,
  });
}
