import { getAddress, isAddress } from 'viem';
import type { Hex } from 'viem';
import { DEMO_ORG } from '@/fixtures/payeeDemo';
import { parseUsdcAmount } from '@/lib/amount';
import type { PayRow } from '@/payee/execute';
import { getReceiptReader } from '@/server/chain';
import { TX_HASH, confirmExecution } from '@/server/executionService';
import { error, json, nowSeconds, readJsonObject, requireAdmin, str } from '@/server/http';
import { getPayeeStore } from '@/server/store';

export const dynamic = 'force-dynamic';

const MAX_ROWS = 500;

/**
 * Record an executed payout (payer, passcode). The body names the transaction
 * and the rows it was meant to pay; the server reads the receipt itself and
 * records only what the chain shows (D31).
 */
export async function POST(request: Request) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  const body = await readJsonObject(request);
  const txHash = str(body?.txHash);
  if (!body || !TX_HASH.test(txHash) || !Array.isArray(body.rows)) {
    return error(400, 'Expected { txHash, rows: [...] }.');
  }
  if (body.rows.length === 0 || body.rows.length > MAX_ROWS) {
    return error(400, `Send between 1 and ${MAX_ROWS} rows.`);
  }
  const rows: PayRow[] = [];
  for (const [i, raw] of (body.rows as unknown[]).entries()) {
    const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    const amount = parseUsdcAmount(str(r.amount));
    const address = str(r.address);
    if (!amount.ok || !isAddress(address, { strict: false })) {
      return error(400, `Row ${i + 1}: expected an address and a USDC amount.`);
    }
    rows.push({
      key: str(r.key) || String(i),
      name: str(r.name).slice(0, 120),
      address: getAddress(address),
      amount: amount.value,
    });
  }
  const reader = getReceiptReader();
  if (!reader) return error(503, 'The chain connection is not configured on this deployment.');
  const result = await confirmExecution(await getPayeeStore(), reader, {
    orgId: DEMO_ORG.id,
    txHash: txHash as Hex,
    rows,
    now: nowSeconds(),
  });
  if (!result) return error(404, 'Demo organization not found.');
  if (result.status === 'unavailable') return json(result, 503);
  return json(result);
}
