import { describe, expect, it } from 'vitest';
import { DEFAULT_DEMO_BATCH_TOTAL_USDC, demoBatchCsv, demoScale } from '@/fixtures/payeeDemo';
import { parsePayoutCsv } from '@/payee/csv';
import { MemoryPayeeStore } from './store/memory';
import { checkRows } from './payoutService';
import { demoSeed } from './payer';
import { checkSampleRowsLocally } from '@/components/PayeeCheck/localCheck';

describe('checking the sample batch in the browser', () => {
  it('decides every row exactly as the server does after a reset', async () => {
    const now = 1_797_000_000;
    const scale = demoScale(DEFAULT_DEMO_BATCH_TOTAL_USDC);
    const rows = parsePayoutCsv(demoBatchCsv(scale)).rows.map((r, i) => ({ ...r, key: `${i}` }));
    const store = new MemoryPayeeStore();
    const seed = demoSeed({});
    await store.reset(seed);
    const server = await checkRows(store, { orgId: seed.org.id, rows, source: 'dashboard', now });

    const local = checkSampleRowsLocally(rows, scale, now);
    expect(local).toEqual(server);
    const count = (d: string) => local.filter((r) => r.result.decision === d).length;
    expect([count('ALLOW'), count('HOLD'), count('BLOCK')]).toEqual([3, 4, 1]);
  });
});
