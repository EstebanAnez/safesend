// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { DEMO_ATTACK, DEMO_ORG, DEMO_SEED, demoBatchCsv, demoScale } from '@/fixtures/payeeDemo';
import { parsePayoutCsv } from '@/payee/csv';
import { demoSeed } from './payer';
import { checkRows, recordRelease } from './payoutService';
import { MemoryPayeeStore } from './store/memory';

const NOW = 1_800_000_000;

async function setup() {
  const store = new MemoryPayeeStore();
  await store.reset(DEMO_SEED);
  return store;
}

describe('payout service', () => {
  it.each([1, 24, 60])(
    'the sample batch scaled to %s USDC keeps every decision and stays under its cap (D42)',
    async (cap) => {
      const store = new MemoryPayeeStore();
      const scale = cap === 1 ? 1 : demoScale(cap);
      await store.reset(cap === 1 ? DEMO_SEED : demoSeed({ DEMO_BATCH_TOTAL_USDC: String(cap) }));
      const parsed = parsePayoutCsv(demoBatchCsv(scale));
      expect(parsed.problems).toEqual([]);
      if (cap !== 1) {
        const total = parsed.rows.reduce((s, r) => s + r.amount, 0n);
        expect(total).toBeLessThanOrEqual(BigInt(cap) * 1_000_000n);
        // Invoice-like cents, never a dust-looking fraction.
        for (const r of parsed.rows) expect(r.amount % 10_000n).toBe(0n);
      }
      const results = await checkRows(store, {
        orgId: DEMO_ORG.id,
        rows: parsed.rows.map((r) => ({ key: String(r.line), ...r })),
        source: 'dashboard',
        now: NOW,
      });
      expect(results?.map((r) => r.result.decision)).toEqual([
        'ALLOW',
        'ALLOW',
        'ALLOW',
        'HOLD',
        'BLOCK',
        'HOLD',
        'HOLD',
        'HOLD',
      ]);
      expect(results?.[3]?.result.reasons[0]?.code).toBe('AMOUNT_UNUSUAL');
    },
  );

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

    // 2,400 USDC: two different approvers (D37).
    const release = {
      by: 'Carla',
      why: 'Annual prepayment, PO 2291 signed by the CFO',
      secondBy: 'Mateo',
    };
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

  it('from 1,000 USDC, the first approval is logged and the row stays HOLD (D37)', async () => {
    const store = await setup();
    const urgent = parsePayoutCsv(demoBatchCsv()).rows[3]!;
    const first = { by: 'Carla', why: 'Annual prepayment, PO 2291 signed by the CFO' };
    expect(
      await recordRelease(store, { orgId: DEMO_ORG.id, ...urgent, ...first, now: NOW }),
    ).toEqual({ ok: true });
    const [held] = (await checkRows(store, {
      orgId: DEMO_ORG.id,
      rows: [{ key: 'x', ...urgent, amountRelease: first }],
      source: 'dashboard',
      now: NOW,
    }))!;
    expect(held?.result.decision).toBe('HOLD');
    expect(held?.result.reasons[0]?.code).toBe('AMOUNT_NEEDS_SECOND_APPROVER');

    // The same person can't be the second approver.
    expect(
      await recordRelease(store, {
        orgId: DEMO_ORG.id,
        ...urgent,
        ...first,
        secondBy: 'CARLA',
        now: NOW,
      }),
    ).toEqual({ ok: false, message: 'The second approver must be someone other than Carla.' });

    const kinds = (await store.listAudit(DEMO_ORG.id)).map((e) => e.kind);
    expect(kinds.filter((k) => k === 'payout-release-approved')).toHaveLength(1);
    expect(kinds).not.toContain('payout-released');
  });
});
