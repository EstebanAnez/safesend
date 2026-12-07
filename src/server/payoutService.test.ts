// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { DEMO_ATTACK, DEMO_ORG, DEMO_SEED, demoBatchCsv } from '@/fixtures/payeeDemo';
import { parsePayoutCsv } from '@/payee/csv';
import { checkRows, recordRelease } from './payoutService';
import { MemoryPayeeStore } from './store/memory';

const NOW = 1_800_000_000;

async function setup() {
  const store = new MemoryPayeeStore();
  await store.reset(DEMO_SEED);
  return store;
}

describe('payout service', () => {
  it('the sample batch shows every outcome, each logged with the engine version', async () => {
    const store = await setup();
    const parsed = parsePayoutCsv(demoBatchCsv());
    expect(parsed.problems).toEqual([]);
    const results = await checkRows(store, {
      orgId: DEMO_ORG.id,
      rows: parsed.rows.map((r) => ({ key: String(r.line), ...r })),
      source: 'dashboard',
      now: NOW,
    });
    expect(results?.map((r) => r.result.decision)).toEqual([
      'ALLOW', // Textiles, first payout (note, not a HOLD)
      'ALLOW', // Café, usual amount
      'ALLOW', // Daniela
      'HOLD', // Café, ~10x its usual amount
      'BLOCK', // Textiles lookalike
      'HOLD', // Café "we updated our wallet"
      'HOLD', // Logística Oruro, not verified
      'HOLD', // unknown vendor
    ]);
    const block = results?.[4]?.result;
    expect(block?.reasons[0]?.comparison?.candidate.toLowerCase()).toBe(
      DEMO_ATTACK.textilesLookalike.toLowerCase(),
    );
    expect(block?.reasons[0]?.imitatedName).toBe('Textiles Sucre SRL');
    expect(block?.recoverTo?.name).toBe('Textiles Sucre SRL');
    expect(results?.[0]?.result.reasons.map((r) => r.code)).toEqual([
      'VERIFIED_MATCH',
      'FIRST_PAYOUT',
    ]);

    const log = await store.listAudit(DEMO_ORG.id);
    expect(log).toHaveLength(8);
    expect(
      log.every(
        (e) => e.kind === 'payout-decision' && e.engineVersion.startsWith('safesend-engine/'),
      ),
    ).toBe(true);
    expect(log[4]?.data).toMatchObject({
      decision: 'BLOCK',
      name: 'Textiles Sucre SRL',
      amountUsdc: '1200',
    });
  });

  it('an amount release turns only that HOLD into ALLOW, and must say who and why', async () => {
    const store = await setup();
    const parsed = parsePayoutCsv(demoBatchCsv());
    const urgent = parsed.rows[3]!;
    expect(
      await recordRelease(store, {
        orgId: DEMO_ORG.id,
        ...urgent,
        by: 'Carla',
        why: 'ok',
        now: NOW,
      }),
    ).toEqual({ ok: false, message: expect.stringMatching(/at least 10 characters/) });

    const release = { by: 'Carla', why: 'Annual prepayment, PO 2291 signed by the CFO' };
    expect(
      await recordRelease(store, { orgId: DEMO_ORG.id, ...urgent, ...release, now: NOW }),
    ).toEqual({ ok: true });
    const [released] = (await checkRows(store, {
      orgId: DEMO_ORG.id,
      rows: [{ key: 'x', ...urgent, amountRelease: release }],
      source: 'dashboard',
      now: NOW,
    }))!;
    expect(released?.result.decision).toBe('ALLOW');
    expect(released?.result.reasons.map((r) => r.code)).toEqual([
      'VERIFIED_MATCH',
      'AMOUNT_RELEASED',
    ]);

    // A release never lifts any other HOLD.
    const emailed = parsed.rows[5]!;
    const [still] = (await checkRows(store, {
      orgId: DEMO_ORG.id,
      rows: [{ key: 'y', ...emailed, amountRelease: release }],
      source: 'dashboard',
      now: NOW,
    }))!;
    expect(still?.result.decision).toBe('HOLD');
    expect(
      (await store.listAudit(DEMO_ORG.id)).filter((e) => e.kind === 'payout-released'),
    ).toHaveLength(1);
  });
});
