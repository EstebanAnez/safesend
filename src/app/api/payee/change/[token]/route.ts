import { error, json, limitVendor, nowSeconds } from '@/server/http';
import { getChangeInviteView } from '@/server/payeeService';
import { getPayeeStore } from '@/server/store';

export const dynamic = 'force-dynamic';

export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const limited = limitVendor(request, token);
  if (limited) return limited;
  const view = await getChangeInviteView(await getPayeeStore(), token, nowSeconds());
  return view ? json(view) : error(404, 'This link is not valid. Ask the payer for a new one.');
}
