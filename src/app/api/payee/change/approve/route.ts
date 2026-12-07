import { getServerVerifier } from '@/server/chain';
import { error, json, limitVendor, nowSeconds, readJsonObject, str } from '@/server/http';
import { submitChangeApproval } from '@/server/payeeService';
import { getPayeeStore } from '@/server/store';

export const dynamic = 'force-dynamic';

/** Step 1 of a change: the current verified wallet approves the new address. */
export async function POST(request: Request) {
  const body = await readJsonObject(request);
  if (!body) return error(400, 'Expected a JSON body.');
  const limited = limitVendor(request, str(body.token));
  if (limited) return limited;
  const chain = getServerVerifier();
  const r = await submitChangeApproval(
    await getPayeeStore(),
    chain.source === 'missing' ? null : chain.verifier,
    {
      token: str(body.token),
      currentWallet: str(body.currentWallet),
      newAddress: str(body.newAddress),
      signature: str(body.signature),
      now: nowSeconds(),
    },
  );
  return r.ok ? json(r.value) : error(r.status, r.message);
}
