import { DEMO_ORG } from '@/fixtures/payeeDemo';
import { error, json, nowSeconds, requireAdmin } from '@/server/http';
import { createChangeInvite } from '@/server/payeeService';
import { getPayeeStore } from '@/server/store';

export const dynamic = 'force-dynamic';

/** A one-time link for a verified payee to approve a new address from their current wallet. */
export async function POST(request: Request, { params }: { params: Promise<{ payeeId: string }> }) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  const { payeeId } = await params;
  const r = await createChangeInvite(await getPayeeStore(), {
    orgId: DEMO_ORG.id,
    payeeId,
    now: nowSeconds(),
  });
  return r.ok ? json({ token: r.value.token }, 201) : error(r.status, r.message);
}
