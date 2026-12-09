import { describe, expect, it } from 'vitest';
import { DEMO_ORG, DEMO_SEED } from '@/fixtures/payeeDemo';
import { addAlert, ALERT_TTL_SECONDS } from '@/payee/alerts';
import type { Payee } from '@/payee/types';
import { a } from '@/test/builders';
import { answerChangeAlert, getAlertView, listAlerts, unfreezePayee } from './alertService';
import { MemoryPayeeStore } from './store/memory';

const NOW = 1_800_000_000;
const OLD = a('abcde00000000000000000000000000000098765');
const NEW = a('9f8e7d6c5b4a39281706f5e4d3c2b1a0918273ff');
const org = DEMO_ORG.id;

const rosa: Payee = addAlert(
  {
    id: 'rosa',
    orgId: org,
    name: 'Rosa',
    verified: { address: OLD, verifiedAt: NOW - 10, method: 'signature', signature: '0x01' },
    pendingChange: {
      newAddress: NEW,
      requestedAt: NOW,
      approvalSignature: '0x02',
      completionToken: 'c',
    },
    createdAt: NOW - 10,
  },
  { token: 'tok', kind: 'change-approved', toAddress: NEW },
  NOW,
);

async function store() {
  const s = new MemoryPayeeStore();
  await s.reset({ ...DEMO_SEED, payees: [...DEMO_SEED.payees, rosa] });
  return s;
}

describe('alert service (D35)', () => {
  it('shows the payee what changed, without needing anything but the link', async () => {
    const view = await getAlertView(await store(), { orgId: org, token: 'tok', now: NOW + 1 });
    expect(view).toMatchObject({
      state: 'open',
      payee: { name: 'Rosa' },
      fromAddress: OLD,
      toAddress: NEW,
      answer: null,
    });
    expect(await getAlertView(await store(), { orgId: org, token: 'x', now: NOW })).toBeNull();
    const late = await getAlertView(await store(), {
      orgId: org,
      token: 'tok',
      now: NOW + ALERT_TTL_SECONDS,
    });
    expect(late?.state).toBe('expired');
  });

  it('"not me" freezes the payee, cancels the change, and is logged; a second answer is refused', async () => {
    const s = await store();
    const r = await answerChangeAlert(s, {
      orgId: org,
      token: 'tok',
      answer: 'not-me',
      now: NOW + 5,
    });
    expect(r.ok && r.value).toMatchObject({ state: 'answered', answer: 'not-me' });
    const saved = await s.getPayee(org, 'rosa');
    expect(saved?.frozen).toEqual({ at: NOW + 5, alertToken: 'tok' });
    expect(saved?.pendingChange).toBeNull();
    expect((await s.listAudit(org)).at(-1)?.kind).toBe('change-reported-by-payee');
    expect(
      await answerChangeAlert(s, { orgId: org, token: 'tok', answer: 'me', now: NOW + 6 }),
    ).toMatchObject({ ok: false, status: 409 });
  });

  it('when "me" and "not me" race on one link, exactly one wins and the payee matches it', async () => {
    for (let i = 0; i < 20; i++) {
      const s = await store();
      const answers = await Promise.all([
        answerChangeAlert(s, { orgId: org, token: 'tok', answer: 'not-me', now: NOW + 5 }),
        answerChangeAlert(s, { orgId: org, token: 'tok', answer: 'me', now: NOW + 5 }),
      ]);
      const won = answers.filter((r) => r.ok);
      expect(won).toHaveLength(1);
      expect(answers.find((r) => !r.ok)).toMatchObject({ status: 409 });
      const winner = won[0]?.ok ? won[0].value.answer : null;
      const saved = await s.getPayee(org, 'rosa');
      expect(Boolean(saved?.frozen)).toBe(winner === 'not-me');
      const reports = (await s.listAudit(org)).filter((e) =>
        ['change-reported-by-payee', 'change-confirmed-by-payee'].includes(e.kind),
      );
      expect(reports).toHaveLength(1);
    }
  });

  it('unfreezing needs who and how, and is logged', async () => {
    const s = await store();
    await answerChangeAlert(s, { orgId: org, token: 'tok', answer: 'not-me', now: NOW + 5 });
    const base = { orgId: org, payeeId: 'rosa', now: NOW + 9 };
    expect(await unfreezePayee(s, { ...base, by: 'Carla', note: 'ok' })).toMatchObject({
      ok: false,
      status: 400,
    });
    const r = await unfreezePayee(s, {
      ...base,
      by: 'Carla',
      note: 'Called Rosa on +591 2 000 0000',
    });
    expect(r.ok).toBe(true);
    expect((await s.getPayee(org, 'rosa'))?.frozen).toBeNull();
    expect((await s.listAudit(org)).at(-1)?.kind).toBe('payee-unfrozen');
  });

  it("the demo outbox lists the payee's alerts, newest first", async () => {
    const r = await listAlerts(await store(), { orgId: org, payeeId: 'rosa' });
    expect(r.ok && r.value.map((x) => x.token)).toEqual(['tok']);
  });
});
