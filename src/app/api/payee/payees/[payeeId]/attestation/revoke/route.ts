import type { Hex } from 'viem';
import { DEMO_ORG } from '@/fixtures/payeeDemo';
import { planRevocation, recordRevocation } from '@/server/attestationService';
import { getReceiptReader } from '@/server/chain';
import { TX_HASH } from '@/server/executionService';
import { error, json, nowSeconds, readJsonObject, requireAdmin, str } from '@/server/http';
import { getPayeeStore } from '@/server/store';

export const dynamic = 'force-dynamic';

type Params = { params: Promise<{ payeeId: string }> };
const UID = /^0x[0-9a-fA-F]{64}$/;

/** GET ?uid=: the call that revokes a payee's stale stamp (D34). */
export async function GET(request: Request, { params }: Params) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  const uid = new URL(request.url).searchParams.get('uid') ?? '';
  if (!UID.test(uid)) return error(400, 'Expected ?uid=0x… (the stamp to revoke).');
  const { payeeId } = await params;
  const r = await planRevocation(await getPayeeStore(), {
    orgId: DEMO_ORG.id,
    payeeId,
    uid: uid as Hex,
  });
  return r.ok ? json(r.value) : error(r.status, r.message);
}

/** POST { uid, txHash }: the server reads the receipt and records the revocation. */
export async function POST(request: Request, { params }: Params) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  const body = await readJsonObject(request);
  const uid = str(body?.uid);
  const txHash = str(body?.txHash);
  if (!UID.test(uid) || !TX_HASH.test(txHash)) return error(400, 'Expected { uid, txHash }.');
  const reader = getReceiptReader();
  if (!reader) return error(503, 'The chain connection is not configured on this deployment.');
  const { payeeId } = await params;
  const r = await recordRevocation(await getPayeeStore(), reader, {
    orgId: DEMO_ORG.id,
    payeeId,
    uid: uid as Hex,
    txHash: txHash as Hex,
    now: nowSeconds(),
  });
  return r.ok ? json({ payee: r.value }) : error(r.status, r.message);
}
