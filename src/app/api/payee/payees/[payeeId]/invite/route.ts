import { DEMO_ORG } from '@/fixtures/payeeDemo';
import { error, json, nowSeconds, requireAdmin } from '@/server/http';
import { createVerifyInvite } from '@/server/payeeService';
import { getPayeeStore } from '@/server/store';

export const dynamic = 'force-dynamic';

/** A fresh verification link for a payee who hasn't verified (or lost the old link). */
export async function POST(request: Request, { params }: { params: Promise<{ payeeId: string }> }) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  const { payeeId } = await params;
  const store = await getPayeeStore();
  const payee = await store.getPayee(DEMO_ORG.id, payeeId);
  if (!payee) return error(404, 'No such payee.');
  if (payee.verified)
    return error(409, `${payee.name} is already verified. Use an address change instead.`);
  const invite = await createVerifyInvite(store, {
    orgId: DEMO_ORG.id,
    payeeId,
    now: nowSeconds(),
  });
  return json({ token: invite.token }, 201);
}
