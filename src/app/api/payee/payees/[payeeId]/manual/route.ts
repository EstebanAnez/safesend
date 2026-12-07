import { DEMO_ORG } from '@/fixtures/payeeDemo';
import { error, json, nowSeconds, readJsonObject, requireAdmin, str } from '@/server/http';
import { manualReverify } from '@/server/payeeService';
import { getPayeeStore } from '@/server/store';

export const dynamic = 'force-dynamic';

/** Lost key: re-verify manually, with who approved it and how. Weaker; always logged. */
export async function POST(request: Request, { params }: { params: Promise<{ payeeId: string }> }) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  const body = await readJsonObject(request);
  if (!body) return error(400, 'Expected a JSON body.');
  const { payeeId } = await params;
  const r = await manualReverify(await getPayeeStore(), {
    orgId: DEMO_ORG.id,
    payeeId,
    newAddress: str(body.newAddress),
    note: str(body.note),
    by: str(body.by),
    now: nowSeconds(),
  });
  return r.ok ? json({ payee: r.value }) : error(r.status, r.message);
}
