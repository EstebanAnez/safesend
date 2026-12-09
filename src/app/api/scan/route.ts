import { parseAddress } from '@/risk/address';
import { scanToJson } from '@/risk/scan';
import { getScanReader } from '@/server/chain';
import { error, json } from '@/server/http';
import { scanGuard } from '@/server/scanGuard';
import { scanLiveWallet } from '@/server/walletScan';

export const dynamic = 'force-dynamic';

/**
 * Wallet scan (D33): GET /api/scan?address=0x… reads that Base Sepolia
 * wallet's latest token transfers and runs the engine over them. Read-only and
 * public data only. A scan spends RPC quota, so it has its own limits: 5 a
 * minute per IP, a global cap on fresh scans, and a 60-second cache per address.
 */
export async function GET(request: Request) {
  if (!scanGuard.allowIp(request.headers)) {
    return error(429, 'Too many scans from here. Wait a minute and try again.');
  }
  const raw = new URL(request.url).searchParams.get('address') ?? '';
  const parsed = parseAddress(raw.trim());
  if (!parsed.ok) {
    return error(400, 'That is not a valid address. Paste the full 0x… address.');
  }
  const hit = scanGuard.cached(parsed.address);
  if (hit !== undefined) return json(hit);
  if (!scanGuard.allowFreshScan()) {
    return error(429, 'The scanner is busy right now. Try again in a minute.');
  }
  const outcome = await scanLiveWallet(parsed.address, { reader: getScanReader() });
  if (!outcome.ok) {
    return error(502, 'The block explorer didn’t answer. Try again in a minute.');
  }
  const body = scanToJson(outcome.scan);
  scanGuard.remember(parsed.address, body);
  return json(body);
}
