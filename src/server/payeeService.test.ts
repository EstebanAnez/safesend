// @vitest-environment node
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { describe, expect, it } from 'vitest';
import { DEMO_ORG, DEMO_PAYEES } from '@/fixtures/payeeDemo';
import { changeTypedData, verificationTypedData } from '@/payee/eip712';
import { lookalikeOf } from '@/test/builders';
import { checkAdmin } from './admin';
import {
  createChangeInvite,
  createPayee,
  getChangeInviteView,
  getInviteView,
  getOrgState,
  manualReverify,
  resetDemo,
  submitChangeApproval,
  submitVerification,
} from './payeeService';
import { RateLimiter } from './rateLimit';
import { MemoryPayeeStore } from './store/memory';

const NOW = 1_800_000_000;

async function setup() {
  const store = new MemoryPayeeStore();
  await store.reset({ org: DEMO_ORG, payees: DEMO_PAYEES });
  return store;
}

/** Sign the way the vendor's phone does: rebuild the message from the invite view. */
async function signFor(store: MemoryPayeeStore, token: string, key = generatePrivateKey()) {
  const account = privateKeyToAccount(key);
  const view = await getInviteView(store, token, NOW);
  if (!view) throw new Error('no invite');
  const payee = (await store.getPayee(DEMO_ORG.id, view.payee.id))!;
  const invite = (await store.getInvite(token))!;
  const signature = await account.signTypedData(
    verificationTypedData(view.org, payee, invite, account.address),
  );
  return { wallet: account.address, signature };
}

describe('payee service', () => {
  it('creates a payee with a one-time link, verifies a signature, and logs it', async () => {
    const store = await setup();
    const created = await createPayee(store, {
      orgId: DEMO_ORG.id,
      name: '  Rosa   Mamani ',
      now: NOW,
    });
    if (!created.ok) throw new Error(created.message);
    expect(created.value.payee).toMatchObject({ name: 'Rosa Mamani', status: 'unverified' });

    const token = created.value.invite.token;
    expect((await getInviteView(store, token, NOW))?.state).toBe('open');
    const { wallet, signature } = await signFor(store, token);

    const ok = await submitVerification(store, null, { token, wallet, signature, now: NOW + 5 });
    expect(ok).toMatchObject({
      ok: true,
      value: { status: 'verified', verifiedAddress: wallet, method: 'signature' },
    });

    // Replay: the same signature can't be used twice.
    const again = await submitVerification(store, null, { token, wallet, signature, now: NOW + 6 });
    expect(again).toMatchObject({ ok: false, status: 409 });
    expect((await getInviteView(store, token, NOW))?.state).toBe('used');

    const kinds = (await store.listAudit(DEMO_ORG.id)).map((e) => e.kind);
    expect(kinds).toEqual([
      'payee-created',
      'invite-created',
      'payee-verified',
      'verification-rejected',
    ]);
    const verified = (await store.listAudit(DEMO_ORG.id)).find((e) => e.kind === 'payee-verified');
    expect(verified?.engineVersion).toMatch(/^safesend-engine\//);
  });

  it('refuses duplicate names and bad expected addresses', async () => {
    const store = await setup();
    expect(
      await createPayee(store, { orgId: DEMO_ORG.id, name: 'café yungas', now: NOW }),
    ).toMatchObject({
      ok: false,
      status: 409,
    });
    expect(
      await createPayee(store, {
        orgId: DEMO_ORG.id,
        name: 'Nuevo',
        expectedAddress: '0x123',
        now: NOW,
      }),
    ).toMatchObject({ ok: false, status: 400 });
  });

  it('rejects a signature from a different wallet than the one claimed', async () => {
    const store = await setup();
    const created = await createPayee(store, { orgId: DEMO_ORG.id, name: 'Rosa', now: NOW });
    if (!created.ok) throw new Error(created.message);
    const token = created.value.invite.token;
    const { signature } = await signFor(store, token);
    const other = privateKeyToAccount(generatePrivateKey()).address;
    const r = await submitVerification(
      store,
      { verifyTypedData: async () => false },
      { token, wallet: other, signature, now: NOW },
    );
    expect(r).toMatchObject({ ok: false, status: 400 });
    // The link survives a bad attempt, so the real payee can still use it.
    expect((await getInviteView(store, token, NOW))?.state).toBe('open');
  });

  it("refuses to verify a lookalike of another payee's verified address", async () => {
    const store = await setup();
    const created = await createPayee(store, { orgId: DEMO_ORG.id, name: 'Rosa', now: NOW });
    if (!created.ok) throw new Error(created.message);
    const target = DEMO_PAYEES[0]!.verified!.address;
    const r = await submitVerification(store, null, {
      token: created.value.invite.token,
      wallet: lookalikeOf(target, 4, 4),
      signature: '0x1234',
      now: NOW,
    });
    expect(r).toMatchObject({ ok: false, status: 400 });
    if (!r.ok) expect(r.message).toMatch(/looks like the one Textiles Sucre SRL verified/);
  });

  it('keeps the link usable when the chain is unavailable', async () => {
    const store = await setup();
    const created = await createPayee(store, { orgId: DEMO_ORG.id, name: 'Rosa', now: NOW });
    if (!created.ok) throw new Error(created.message);
    const wrapped = `0x${'00'.repeat(300)}`;
    const r = await submitVerification(store, null, {
      token: created.value.invite.token,
      wallet: privateKeyToAccount(generatePrivateKey()).address,
      signature: wrapped,
      now: NOW,
    });
    expect(r).toMatchObject({ ok: false, status: 503 });
    expect((await getInviteView(store, created.value.invite.token, NOW))?.state).toBe('open');
  });

  it('reset returns the demo org to its fixtures and logs the reset', async () => {
    const store = await setup();
    await createPayee(store, { orgId: DEMO_ORG.id, name: 'Rosa', now: NOW });
    await resetDemo(store, { org: DEMO_ORG, payees: DEMO_PAYEES }, NOW);
    const state = await getOrgState(store, DEMO_ORG.id);
    expect(state?.payees.map((p) => p.name)).toEqual(DEMO_PAYEES.map((p) => p.name));
    expect((await store.listAudit(DEMO_ORG.id)).map((e) => e.kind)).toEqual(['demo-reset']);
  });
});

describe('presenter passcode and rate limit', () => {
  const headers = (key?: string) => new Headers(key ? { 'x-demo-admin-key': key } : {});

  it('requires DEMO_ADMIN_KEY in production and refuses when it is not configured', () => {
    expect(checkAdmin(headers(), { NODE_ENV: 'production' })).toMatchObject({
      ok: false,
      status: 503,
    });
    expect(
      checkAdmin(headers('nope'), { NODE_ENV: 'production', DEMO_ADMIN_KEY: 'secret-pass' }),
    ).toMatchObject({
      ok: false,
      status: 401,
    });
    expect(
      checkAdmin(headers('secret-pass'), { NODE_ENV: 'production', DEMO_ADMIN_KEY: 'secret-pass' }),
    ).toEqual({
      ok: true,
    });
    // Local development works without configuring it.
    expect(checkAdmin(headers(), { NODE_ENV: 'development' })).toEqual({ ok: true });
  });

  it('limits each client per window', () => {
    const limiter = new RateLimiter(2, 1000);
    expect([limiter.take('a', 0), limiter.take('a', 1), limiter.take('a', 2)]).toEqual([
      true,
      true,
      false,
    ]);
    expect(limiter.take('b', 2)).toBe(true);
    expect(limiter.take('a', 1001)).toBe(true);
  });
});

describe('change of address (both keys)', () => {
  /** A payee verified with a known key, so the test can sign as their current wallet. */
  async function verifiedPayee(store: MemoryPayeeStore) {
    const created = await createPayee(store, { orgId: DEMO_ORG.id, name: 'Rosa', now: NOW });
    if (!created.ok) throw new Error(created.message);
    const oldKey = generatePrivateKey();
    const { wallet, signature } = await signFor(store, created.value.invite.token, oldKey);
    const r = await submitVerification(store, null, {
      token: created.value.invite.token,
      wallet,
      signature,
      now: NOW,
    });
    if (!r.ok) throw new Error(r.message);
    return { payeeId: created.value.payee.id, old: privateKeyToAccount(oldKey) };
  }

  async function approve(
    store: MemoryPayeeStore,
    token: string,
    signer: ReturnType<typeof privateKeyToAccount>,
    newAddress: `0x${string}`,
  ) {
    const view = (await getChangeInviteView(store, token, NOW))!;
    const signature = await signer.signTypedData(
      changeTypedData(view.org, view.payee, view.invite, signer.address, newAddress),
    );
    return submitChangeApproval(store, null, {
      token,
      currentWallet: signer.address,
      newAddress,
      signature,
      now: NOW + 10,
    });
  }

  it('old key approves; the address only moves once the new key verifies too', async () => {
    const store = await setup();
    const { payeeId, old } = await verifiedPayee(store);
    const change = await createChangeInvite(store, { orgId: DEMO_ORG.id, payeeId, now: NOW });
    if (!change.ok) throw new Error(change.message);

    const next = privateKeyToAccount(generatePrivateKey());
    const approved = await approve(store, change.value.token, old, next.address);
    if (!approved.ok) throw new Error(approved.message);
    expect(approved.value.payee).toMatchObject({
      status: 'change-pending',
      verifiedAddress: old.address,
      pendingAddress: next.address,
    });

    // A different wallet can't finish the change.
    const stranger = await signFor(store, approved.value.completionToken);
    expect(
      await submitVerification(store, null, {
        token: approved.value.completionToken,
        ...stranger,
        now: NOW + 20,
      }),
    ).toMatchObject({ ok: false, status: 400 });

    // The new wallet finishes it.
    const view = (await getInviteView(store, approved.value.completionToken, NOW))!;
    const sig = await next.signTypedData(
      verificationTypedData(view.org, view.payee, view.invite, next.address),
    );
    const done = await submitVerification(store, null, {
      token: approved.value.completionToken,
      wallet: next.address,
      signature: sig,
      now: NOW + 30,
    });
    expect(done).toMatchObject({
      ok: true,
      value: { status: 'verified', verifiedAddress: next.address, pendingAddress: null },
    });

    const kinds = (await store.listAudit(DEMO_ORG.id)).map((e) => e.kind);
    expect(kinds.slice(-5)).toEqual([
      'invite-created',
      'change-approved-by-old-key',
      'change-alert-sent', // "Was this you?" to the payee's contact (D35)
      'verification-rejected',
      'change-completed',
    ]);
  });

  it('an approval signed by any other wallet is refused, and the link survives', async () => {
    const store = await setup();
    const { payeeId } = await verifiedPayee(store);
    const change = await createChangeInvite(store, { orgId: DEMO_ORG.id, payeeId, now: NOW });
    if (!change.ok) throw new Error(change.message);
    const attacker = privateKeyToAccount(generatePrivateKey());
    const r = await approve(store, change.value.token, attacker, attacker.address);
    expect(r).toMatchObject({ ok: false, status: 400 });
    if (!r.ok) expect(r.message).toMatch(/must be approved from the wallet that is verified now/);
    expect((await getChangeInviteView(store, change.value.token, NOW))?.state).toBe('open');
  });

  it('a change link is only for verified payees', async () => {
    const store = await setup();
    expect(
      await createChangeInvite(store, { orgId: DEMO_ORG.id, payeeId: 'logistica-oruro', now: NOW }),
    ).toMatchObject({ ok: false, status: 409 });
  });

  it('manual re-verification needs who and how, and is logged as weaker', async () => {
    const store = await setup();
    const to = privateKeyToAccount(generatePrivateKey()).address;
    expect(
      await manualReverify(store, {
        orgId: DEMO_ORG.id,
        payeeId: 'cafe-yungas',
        newAddress: to,
        note: 'called',
        by: 'Carla',
        now: NOW,
      }),
    ).toMatchObject({ ok: false, status: 400 });
    const ok = await manualReverify(store, {
      orgId: DEMO_ORG.id,
      payeeId: 'cafe-yungas',
      newAddress: to,
      note: 'Called +591 2 000 0000 on Dec 9; owner read the address back',
      by: 'Carla',
      now: NOW,
    });
    expect(ok).toMatchObject({ ok: true, value: { verifiedAddress: to, method: 'manual' } });
    const [manual, alert] = (await store.listAudit(DEMO_ORG.id)).slice(-2);
    expect(manual).toMatchObject({ kind: 'manual-reverification', data: { by: 'Carla' } });
    // A manual change is exactly what a fraudster talks a payer into: the payee is alerted (D35).
    expect(alert).toMatchObject({
      kind: 'change-alert-sent',
      data: { kind: 'manual-reverification' },
    });
    expect(manual?.summary).toMatch(/weaker than a signature/);
  });
});
