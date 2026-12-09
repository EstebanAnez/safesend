import { DEMO_ORG } from '@/fixtures/payeeDemo';
import { answerChangeAlert, getAlertView } from '@/server/alertService';
import { error, json, limitVendor, nowSeconds, readJsonObject, str } from '@/server/http';
import { getPayeeStore } from '@/server/store';

export const dynamic = 'force-dynamic';

type Params = { params: Promise<{ token: string }> };

/** The payee's "Was this you?" page (D35). Open, like an invite link; rate-limited per link. */
export async function GET(request: Request, { params }: Params) {
  const { token } = await params;
  const limited = limitVendor(request, token);
  if (limited) return limited;
  const view = await getAlertView(await getPayeeStore(), {
    orgId: DEMO_ORG.id,
    token,
    now: nowSeconds(),
  });
  return view ? json(view) : error(404, 'This link is not valid.');
}

/** POST { answer: "me" | "not-me" }. */
export async function POST(request: Request, { params }: Params) {
  const { token } = await params;
  const limited = limitVendor(request, token);
  if (limited) return limited;
  const answer = str((await readJsonObject(request))?.answer);
  if (answer !== 'me' && answer !== 'not-me') {
    return error(400, 'Expected { answer: "me" } or { answer: "not-me" }.');
  }
  const r = await answerChangeAlert(await getPayeeStore(), {
    orgId: DEMO_ORG.id,
    token,
    answer,
    now: nowSeconds(),
  });
  return r.ok ? json(r.value) : error(r.status, r.message);
}
