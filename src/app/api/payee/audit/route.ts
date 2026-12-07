import { DEMO_ORG } from '@/fixtures/payeeDemo';
import { json } from '@/server/http';
import { getPayeeStore } from '@/server/store';

export const dynamic = 'force-dynamic';

export async function GET() {
  const events = await (await getPayeeStore()).listAudit(DEMO_ORG.id);
  return json({ events: events.reverse() });
}
