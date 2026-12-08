import { parseAddress } from '@/risk/address';
import { scanToJson } from '@/risk/scan';
import { getScanReader } from '@/server/chain';
import { error, json, limitVendor } from '@/server/http';
import { scanLiveWallet } from '@/server/walletScan';

export const dynamic = 'force-dynamic';

/**
 * Wallet scan (D33): GET /api/scan?address=0x… reads that Base Sepolia
 * wallet's latest token transfers and runs the engine over them. Read-only and
 * public data only; rate-limited like the other open routes.
 */
export async function GET(request: Request) {
  const limited = limitVendor(request);
  if (limited) return limited;
  const raw = new URL(request.url).searchParams.get('address') ?? '';
  const parsed = parseAddress(raw.trim());
  if (!parsed.ok) {
    return error(400, 'That is not a valid address. Paste the full 0x… address.');
  }
  const outcome = await scanLiveWallet(parsed.address, { reader: getScanReader() });
  if (!outcome.ok) {
    return error(502, 'The block explorer didn’t answer. Try again in a minute.');
  }
  return json(scanToJson(outcome.scan));
}
