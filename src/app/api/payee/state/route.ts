import { DEMO_ORG } from '@/fixtures/payeeDemo';
import { error, guarded, json } from '@/server/http';
import { getOrgState } from '@/server/payeeService';
import { getPayeeStore } from '@/server/store';

export const dynamic = 'force-dynamic';

export const GET = () =>
  guarded(async () => {
    const state = await getOrgState(await getPayeeStore(), DEMO_ORG.id);
    return state ? json(state) : error(404, 'Demo organization not found.');
  });
