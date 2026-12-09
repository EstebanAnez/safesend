import { zeroAddress } from 'viem';
import type { Hex } from 'viem';
import { describe, expect, it } from 'vitest';
import { CANONICAL_USDC } from '@/config/chain';
import { DEFAULT_RISK_CONFIG } from '@/risk/config';
import { a, lookalikeOf, USER } from '@/test/builders';
import {
  ADDRESS_CHANGE_COOLING_OFF_SECONDS,
  applyChangeApproval,
  applyManualReverification,
  applyVerification,
  checkChangeApproval,
  checkInvite,
  checkManualReverification,
  checkVerification,
  continuityErrorText,
  coolingOffEndsAt,
} from './continuity';
import type { Invite, Org, Payee } from './types';

const NOW = 1_800_000_000;
const SIG = '0xdeadbeef' as Hex;
const org: Org = { id: 'org', name: 'Andes Imports LLC', payerAddress: USER };
const TEXTILES = a('abcde00000000000000000000000000000098765');
const CAFE = a('1234500000000000000000000000000000054321');
const NEW_WALLET = a('9f8e7d6c5b4a39281706f5e4d3c2b1a0918273ff');

const verified = (id: string, name: string, address = TEXTILES): Payee => ({
  id,
  orgId: org.id,
  name,
  verified: { address, verifiedAt: NOW - 100, method: 'signature', signature: SIG },
  pendingChange: null,
  createdAt: NOW - 1000,
});
const fresh = (id: string, name: string, expectedAddress?: Payee['expectedAddress']): Payee => ({
  id,
  orgId: org.id,
  name,
  ...(expectedAddress ? { expectedAddress } : {}),
  verified: null,
  pendingChange: null,
  createdAt: NOW - 1000,
});
const invite = (over: Partial<Invite> = {}): Invite => ({
  token: 'tok',
  orgId: org.id,
  payeeId: 'p1',
  purpose: 'verify',
  nonce: `0x${'11'.repeat(32)}`,
  issuedAt: NOW - 10,
  expiresAt: NOW + 3600,
  usedAt: null,
  ...over,
});
const ctx = (payees: Payee[]) => ({ org, payees, config: DEFAULT_RISK_CONFIG });

describe('invites', () => {
  it('reject a used, expired, wrong-purpose or wrong-payee invite', () => {
    expect(checkInvite(null, { purpose: 'verify' }, NOW)).toBe('not-found');
    expect(checkInvite(invite({ usedAt: NOW - 1 }), { purpose: 'verify' }, NOW)).toBe('used');
    expect(checkInvite(invite({ expiresAt: NOW }), { purpose: 'verify' }, NOW)).toBe('expired');
    expect(checkInvite(invite(), { purpose: 'change' }, NOW)).toBe('wrong-purpose');
    expect(checkInvite(invite(), { purpose: 'verify', payeeId: 'p2' }, NOW)).toBe('wrong-payee');
    expect(checkInvite(invite(), { purpose: 'verify', payeeId: 'p1' }, NOW)).toBeNull();
  });
});

describe('first verification', () => {
  it('accepts a clean address and records a signature verification', () => {
    const payee = fresh('p1', 'Café Yungas');
    const r = checkVerification({
      ...ctx([payee]),
      payeeId: 'p1',
      payee,
      invite: invite(),
      wallet: CAFE,
      now: NOW,
    });
    expect(r).toEqual({ ok: true, value: CAFE });
    const after = applyVerification(payee, invite(), CAFE, SIG, NOW);
    expect(after.verified).toEqual({
      address: CAFE,
      verifiedAt: NOW,
      method: 'signature',
      signature: SIG,
    });
  });

  it("enforces the payer's expected address", () => {
    const payee = fresh('p1', 'Café Yungas', CAFE);
    const r = checkVerification({
      ...ctx([payee]),
      payeeId: 'p1',
      payee,
      invite: invite(),
      wallet: NEW_WALLET,
      now: NOW,
    });
    expect(r).toEqual({ ok: false, error: { code: 'not-expected-address', expected: CAFE } });
  });

  it('refuses structural problems: zero, token contract, the payer itself, invalid', () => {
    const payee = fresh('p1', 'Café Yungas');
    for (const [wallet, code] of [
      [zeroAddress, 'zero-address'],
      [CANONICAL_USDC.address, 'token-contract'],
      [USER, 'payer-address'],
      ['0x123', 'invalid-address'],
    ] as const) {
      const r = checkVerification({
        ...ctx([payee]),
        payeeId: 'p1',
        payee,
        invite: invite(),
        wallet,
        now: NOW,
      });
      expect(r.ok ? null : r.error.code).toBe(code);
    }
  });

  it("refuses a lookalike of another verified payee's address (a leaked invite can't plant one)", () => {
    const other = verified('p0', 'Textiles Sucre SRL');
    const payee = fresh('p1', 'Café Yungas');
    const look = lookalikeOf(TEXTILES, 4, 4);
    const r = checkVerification({
      ...ctx([other, payee]),
      payeeId: 'p1',
      payee,
      invite: invite(),
      wallet: look,
      now: NOW,
    });
    if (r.ok) throw new Error('expected a refusal');
    expect(r.error.code).toBe('lookalike-of-other-payee');
    expect(continuityErrorText(r.error)).toMatch(/looks like the one Textiles Sucre SRL verified/);
  });

  it('refuses an address already verified for another payee', () => {
    const other = verified('p0', 'Textiles Sucre SRL');
    const payee = fresh('p1', 'Café Yungas');
    const r = checkVerification({
      ...ctx([other, payee]),
      payeeId: 'p1',
      payee,
      invite: invite(),
      wallet: TEXTILES,
      now: NOW,
    });
    expect(r.ok ? null : r.error.code).toBe('belongs-to-other-payee');
  });
});

describe('change of address with key continuity', () => {
  const payee = verified('p1', 'Textiles Sucre SRL');
  const changeInvite = invite({ purpose: 'change' });

  it('must be approved from the CURRENT verified key', () => {
    const r = checkChangeApproval({
      ...ctx([payee]),
      payeeId: 'p1',
      payee,
      invite: changeInvite,
      currentWallet: NEW_WALLET, // an attacker's own wallet
      newAddress: NEW_WALLET,
      now: NOW,
    });
    expect(r).toEqual({ ok: false, error: { code: 'not-current-key', current: TEXTILES } });
  });

  it('cannot change a payee that never verified, or to the same address', () => {
    const unverified = fresh('p1', 'Textiles Sucre SRL');
    expect(
      checkChangeApproval({
        ...ctx([unverified]),
        payeeId: 'p1',
        payee: unverified,
        invite: changeInvite,
        currentWallet: TEXTILES,
        newAddress: NEW_WALLET,
        now: NOW,
      }),
    ).toEqual({ ok: false, error: { code: 'not-verified' } });
    const same = checkChangeApproval({
      ...ctx([payee]),
      payeeId: 'p1',
      payee,
      invite: changeInvite,
      currentWallet: TEXTILES,
      newAddress: TEXTILES,
      now: NOW,
    });
    expect(same.ok ? null : same.error.code).toBe('same-address');
  });

  it('approval alone does not move payments; the new key must verify too', () => {
    const ok = checkChangeApproval({
      ...ctx([payee]),
      payeeId: 'p1',
      payee,
      invite: changeInvite,
      currentWallet: TEXTILES,
      newAddress: NEW_WALLET,
      now: NOW,
    });
    expect(ok).toEqual({ ok: true, value: { currentWallet: TEXTILES, newAddress: NEW_WALLET } });

    const pending = applyChangeApproval(payee, NEW_WALLET, SIG, 'tok2', NOW);
    expect(pending.verified?.address).toBe(TEXTILES);
    expect(pending.pendingChange?.newAddress).toBe(NEW_WALLET);

    const completion = invite({
      token: 'tok2',
      expectedAddress: NEW_WALLET,
      completesChange: true,
    });
    // Some other wallet can't complete it.
    const wrong = checkVerification({
      ...ctx([pending]),
      payeeId: 'p1',
      payee: pending,
      invite: completion,
      wallet: CAFE,
      now: NOW,
    });
    expect(wrong.ok ? null : wrong.error.code).toBe('not-expected-address');

    const right = checkVerification({
      ...ctx([pending]),
      payeeId: 'p1',
      payee: pending,
      invite: completion,
      wallet: NEW_WALLET,
      now: NOW,
    });
    expect(right).toEqual({ ok: true, value: NEW_WALLET });
    const done = applyVerification(pending, completion, NEW_WALLET, SIG, NOW + 5);
    expect(done.verified?.address).toBe(NEW_WALLET);
    expect(done.pendingChange).toBeNull();
    // The replaced address is remembered, which starts the cooling-off period (D32).
    expect(done.verified?.previousAddress).toBe(TEXTILES);
    expect(coolingOffEndsAt(done)).toBe(NOW + 5 + ADDRESS_CHANGE_COOLING_OFF_SECONDS);
  });

  it("refuses a new address that looks like another verified payee's", () => {
    const cafe = verified('p2', 'Café Yungas', CAFE);
    const r = checkChangeApproval({
      ...ctx([payee, cafe]),
      payeeId: 'p1',
      payee,
      invite: changeInvite,
      currentWallet: TEXTILES,
      newAddress: lookalikeOf(CAFE, 4, 4),
      now: NOW,
    });
    expect(r.ok ? null : r.error.code).toBe('lookalike-of-other-payee');
  });
});

describe('lost key: manual re-verification', () => {
  const payee = verified('p1', 'Textiles Sucre SRL');

  it('needs an approver and a real note, and is recorded as manual (weaker)', () => {
    const base = { ...ctx([payee]), payeeId: 'p1', payee, newAddress: NEW_WALLET };
    expect(checkManualReverification({ ...base, note: 'called', by: 'Carla' })).toEqual({
      ok: false,
      error: { code: 'note-too-short' },
    });
    expect(
      checkManualReverification({ ...base, note: 'called +1 555 0100 on Dec 9', by: ' ' }),
    ).toEqual({
      ok: false,
      error: { code: 'missing-approver' },
    });
    const ok = checkManualReverification({
      ...base,
      note: 'called +1 555 0100 on Dec 9',
      by: 'Carla',
    });
    expect(ok.ok).toBe(true);
    const after = applyManualReverification(
      payee,
      NEW_WALLET,
      'called +1 555 0100 on Dec 9',
      'Carla',
      NOW,
    );
    expect(after.verified).toMatchObject({
      address: NEW_WALLET,
      method: 'manual',
      by: 'Carla',
      previousAddress: TEXTILES,
    });
    expect(coolingOffEndsAt(after)).toBe(NOW + ADDRESS_CHANGE_COOLING_OFF_SECONDS);
  });
});
