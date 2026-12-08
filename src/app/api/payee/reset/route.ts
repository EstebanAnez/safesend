import { demoSeed } from '@/server/payer';
import { json, nowSeconds, requireAdmin } from '@/server/http';
import { resetDemo } from '@/server/payeeService';
import { getPayeeStore } from '@/server/store';

export const dynamic = 'force-dynamic';

/** Wipe the demo org back to its fixtures before each run. */
export async function POST(request: Request) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  await resetDemo(await getPayeeStore(), demoSeed(), nowSeconds());
  return json({ ok: true });
}
