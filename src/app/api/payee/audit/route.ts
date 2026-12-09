import { DEMO_ORG } from '@/fixtures/payeeDemo';
import { guarded, json } from '@/server/http';
import { getPayeeStore } from '@/server/store';

export const dynamic = 'force-dynamic';

export const GET = () =>
  guarded(async () => {
    const events = await (await getPayeeStore()).listAudit(DEMO_ORG.id);
    return json({ events: events.reverse() });
  });
