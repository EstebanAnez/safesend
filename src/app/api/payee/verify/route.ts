import { getServerVerifier } from '@/server/chain';
import { error, json, limitVendor, nowSeconds, readJsonObject, str } from '@/server/http';
import { submitVerification } from '@/server/payeeService';
import { getPayeeStore } from '@/server/store';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const body = await readJsonObject(request);
  if (!body) return error(400, 'Expected a JSON body.');
  const limited = limitVendor(request, str(body.token));
  if (limited) return limited;
  const chain = getServerVerifier();
  const result = await submitVerification(
    await getPayeeStore(),
    chain.source === 'missing' ? null : chain.verifier,
    {
      token: str(body.token),
      wallet: str(body.wallet),
      signature: str(body.signature),
      now: nowSeconds(),
    },
  );
  return result.ok ? json({ payee: result.value }) : error(result.status, result.message);
}
