import { DEMO_ORG } from '@/fixtures/payeeDemo';
import { unfreezePayee } from '@/server/alertService';
import { error, json, nowSeconds, readJsonObject, requireAdmin, str } from '@/server/http';
import { getPayeeStore } from '@/server/store';

export const dynamic = 'force-dynamic';

/** Unfreeze a payee who reported a change as "not me" (D35): { by, note }, both logged. */
export async function POST(request: Request, { params }: { params: Promise<{ payeeId: string }> }) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  const body = await readJsonObject(request);
  if (!body) return error(400, 'Expected { by, note }.');
  const { payeeId } = await params;
  const r = await unfreezePayee(await getPayeeStore(), {
    orgId: DEMO_ORG.id,
    payeeId,
    by: str(body.by),
    note: str(body.note),
    now: nowSeconds(),
  });
  return r.ok ? json({ payee: r.value }) : error(r.status, r.message);
}
