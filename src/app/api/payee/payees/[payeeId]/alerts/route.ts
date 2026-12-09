import { DEMO_ORG } from '@/fixtures/payeeDemo';
import { listAlerts } from '@/server/alertService';
import { error, json, requireAdmin } from '@/server/http';
import { getPayeeStore } from '@/server/store';

export const dynamic = 'force-dynamic';

/** Demo outbox (D35): the alerts that would have been sent to this payee, with links. Passcode. */
export async function GET(request: Request, { params }: { params: Promise<{ payeeId: string }> }) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  const { payeeId } = await params;
  const r = await listAlerts(await getPayeeStore(), { orgId: DEMO_ORG.id, payeeId });
  return r.ok ? json({ alerts: r.value }) : error(r.status, r.message);
}
