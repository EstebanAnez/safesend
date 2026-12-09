import type { Address } from 'viem';
import { parseAddress } from '@/risk/address';
import { lookupBasename } from '@/server/basenames';
import { getNameReader } from '@/server/chain';
import { error, json, limitVendor } from '@/server/http';

export const dynamic = 'force-dynamic';

const MAX_ADDRESSES = 25;

/**
 * Basenames display (D39): GET /api/names?address=0x…&address=0x… returns
 * { names: { [address]: name | null } }. Public, read-only data; rate-limited
 * like the other open routes. A name is decoration only: it is never used to
 * decide anything.
 */
export async function GET(request: Request) {
  const limited = limitVendor(request);
  if (limited) return limited;
  const raw = new URL(request.url).searchParams.getAll('address');
  if (raw.length === 0 || raw.length > MAX_ADDRESSES) {
    return error(400, `Send between 1 and ${MAX_ADDRESSES} addresses.`);
  }
  const addresses: Address[] = [];
  for (const r of raw) {
    const parsed = parseAddress(r.trim());
    if (!parsed.ok) return error(400, 'Every address must be a full 0x… address.');
    addresses.push(parsed.address);
  }
  const reader = getNameReader();
  const names: Record<string, string | null> = {};
  await Promise.all(
    addresses.map(async (a) => {
      names[a] = reader ? await lookupBasename(a, reader) : null;
    }),
  );
  return json({ names });
}
