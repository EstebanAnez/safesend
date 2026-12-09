import type { Hex } from 'viem';
import { DEMO_ORG } from '@/fixtures/payeeDemo';
import { SCHEMA_REGISTRY_ADDRESS } from '@/payee/attestation';
import { planAttestation, recordAttestation } from '@/server/attestationService';
import { getReceiptReader, getSchemaChecker } from '@/server/chain';
import { TX_HASH } from '@/server/executionService';
import { error, json, nowSeconds, readJsonObject, requireAdmin, str } from '@/server/http';
import { getPayeeStore } from '@/server/store';

export const dynamic = 'force-dynamic';

type Params = { params: Promise<{ payeeId: string }> };

/** The calls the payer's wallet sends to publish this payee's verification onchain (D34). */
export async function GET(request: Request, { params }: Params) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  const schema = getSchemaChecker(SCHEMA_REGISTRY_ADDRESS);
  if (!schema) return error(503, 'The chain connection is not configured on this deployment.');
  const { payeeId } = await params;
  const r = await planAttestation(await getPayeeStore(), schema, { orgId: DEMO_ORG.id, payeeId });
  return r.ok ? json(r.value) : error(r.status, r.message);
}

/** After the wallet sent it: { txHash }. The server reads the receipt and records the stamp. */
export async function POST(request: Request, { params }: Params) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  const txHash = str((await readJsonObject(request))?.txHash);
  if (!TX_HASH.test(txHash)) return error(400, 'Expected { txHash }.');
  const reader = getReceiptReader();
  if (!reader) return error(503, 'The chain connection is not configured on this deployment.');
  const { payeeId } = await params;
  const r = await recordAttestation(await getPayeeStore(), reader, {
    orgId: DEMO_ORG.id,
    payeeId,
    txHash: txHash as Hex,
    now: nowSeconds(),
  });
  return r.ok ? json({ payee: r.value }) : error(r.status, r.message);
}
