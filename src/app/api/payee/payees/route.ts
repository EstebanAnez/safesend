import { DEMO_ORG } from '@/fixtures/payeeDemo';
import { error, json, nowSeconds, readJsonObject, requireAdmin, str } from '@/server/http';
import { createPayee } from '@/server/payeeService';
import { getPayeeStore } from '@/server/store';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  const body = await readJsonObject(request);
  if (!body) return error(400, 'Expected a JSON body.');
  const result = await createPayee(await getPayeeStore(), {
    orgId: DEMO_ORG.id,
    name: str(body.name),
    expectedAddress: str(body.expectedAddress),
    now: nowSeconds(),
  });
  if (!result.ok) return error(result.status, result.message);
  return json({ payee: result.value.payee, token: result.value.invite.token }, 201);
}
