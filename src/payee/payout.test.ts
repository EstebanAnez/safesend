import { zeroAddress } from 'viem';
import type { Address, Hex } from 'viem';
import { describe, expect, it } from 'vitest';
import { CANONICAL_USDC } from '@/config/chain';
import { DEFAULT_RISK_CONFIG } from '@/risk/config';
import { a, lookalikeOf, USER } from '@/test/builders';
import { checkPayout, releaseComplete, TWO_PERSON_RELEASE_MIN, utcStamp } from './payout';
import type { PayoutContext } from './payout';
import type { Org, Payee } from './types';

const NOW = 1_800_000_000;
const org: Org = { id: 'org', name: 'Andes Imports LLC', payerAddress: USER };
const TEXTILES = a('abcde00000000000000000000000000000098765');
const CAFE = a('1234500000000000000000000000000000054321');
const STRANGER = a('9f8e7d6c5b4a39281706f5e4d3c2b1a0918273ff');
const usdc = (n: number) => BigInt(n) * 1_000_000n;

const payee = (
  id: string,
  name: string,
  address: Address | null,
  method: 'signature' | 'manual' | 'seeded' = 'signature',
): Payee => ({
  id,
  orgId: org.id,
  name,
  verified: address ? { address, verifiedAt: NOW, method, signature: '0x01' as Hex } : null,
  pendingChange: null,
  createdAt: NOW,
});

const textiles = payee('textiles', 'Textiles Sucre SRL', TEXTILES);
const cafe = payee('cafe', 'Café Yungas', CAFE);
const pendingVendor = payee('oruro', 'Logística Oruro', null);

const ctx = (over: Partial<PayoutContext> = {}): PayoutContext => ({
  org,
  payees: [textiles, cafe, pendingVendor],
  history: [],
  config: DEFAULT_RISK_CONFIG,
  now: NOW,
  ...over,
});

describe('checkPayout: ALLOW', () => {
  it('a verified payee at the exact verified address', () => {
    const r = checkPayout(
      { name: 'Textiles Sucre SRL', address: TEXTILES, amount: usdc(500) },
      ctx(),
    );
    expect(r.decision).toBe('ALLOW');
    expect(r.reasons[0]?.code).toBe('VERIFIED_MATCH');
    expect(r.verifiedAddress).toBe(TEXTILES);
  });

  it('matches the name ignoring case and surrounding spaces, and the address in any case', () => {
    const r = checkPayout(
      { name: '  textiles sucre srl ', address: TEXTILES.toLowerCase(), amount: usdc(5) },
      ctx(),
    );
    expect(r.decision).toBe('ALLOW');
  });

  it('says when the verification was manual (weaker) or seeded demo data', () => {
    const manual = payee('textiles', 'Textiles Sucre SRL', TEXTILES, 'manual');
    const r = checkPayout(
      { payeeId: 'textiles', address: TEXTILES, amount: usdc(5) },
      ctx({ payees: [manual] }),
    );
    expect(r.reasons[0]?.explanation).toMatch(/weaker than a signature/);
  });
});

describe('checkPayout: HOLD', () => {
  it('an address that is not the one the payee verified (the email-change attack)', () => {
    const r = checkPayout(
      { name: 'Textiles Sucre SRL', address: STRANGER, amount: usdc(500) },
      ctx(),
    );
    expect(r.decision).toBe('HOLD');
    const [reason] = r.reasons;
    expect(`${reason?.title}. ${reason?.explanation}`).toBe(
      "This isn't the address Textiles Sucre SRL verified. An email can't change this. Ask Textiles Sucre SRL to approve the change from their verified wallet.",
    );
  });

  it("another verified payee's exact address under this payee's name", () => {
    const r = checkPayout({ name: 'Textiles Sucre SRL', address: CAFE, amount: usdc(5) }, ctx());
    expect(r.decision).toBe('HOLD');
    expect(r.reasons[0]?.code).toBe('ADDRESS_NOT_VERIFIED');
  });

  it('a change approved by the old key but not yet verified by the new one', () => {
    const pending: Payee = {
      ...textiles,
      pendingChange: {
        newAddress: STRANGER,
        requestedAt: NOW,
        approvalSignature: '0x01',
        completionToken: 't',
      },
    };
    const r = checkPayout(
      { payeeId: 'textiles', address: STRANGER, amount: usdc(5) },
      ctx({ payees: [pending, cafe] }),
    );
    expect(r.decision).toBe('HOLD');
    expect(r.reasons[0]?.explanation).toMatch(/new wallet hasn't signed yet/);
  });

  it('an unverified payee, and an unknown one', () => {
    expect(
      checkPayout({ name: 'Logística Oruro', address: STRANGER, amount: usdc(5) }, ctx()).reasons[0]
        ?.code,
    ).toBe('PAYEE_UNVERIFIED');
    expect(
      checkPayout({ name: 'Nobody SA', address: STRANGER, amount: usdc(5) }, ctx()).reasons[0]
        ?.code,
    ).toBe('PAYEE_UNKNOWN');
  });

  it('an amount far above this payee’s history (D11), releasable with a note', () => {
    const history = [100, 110, 90].map((n) => ({ payeeId: 'textiles', amount: usdc(n) }));
    const held = checkPayout(
      { payeeId: 'textiles', address: TEXTILES, amount: usdc(600) },
      ctx({ history }),
    );
    expect(held.decision).toBe('HOLD');
    expect(held.reasons[0]?.code).toBe('AMOUNT_UNUSUAL');

    // 5 × the median (100) is the edge: 500 is fine.
    expect(
      checkPayout({ payeeId: 'textiles', address: TEXTILES, amount: usdc(500) }, ctx({ history }))
        .decision,
    ).toBe('ALLOW');

    const released = checkPayout(
      { payeeId: 'textiles', address: TEXTILES, amount: usdc(600) },
      ctx({ history, amountRelease: { by: 'Carla', why: 'Annual prepayment, invoice INV-2291' } }),
    );
    expect(released.decision).toBe('ALLOW');
    expect(released.reasons.map((r) => r.code)).toEqual(['VERIFIED_MATCH', 'AMOUNT_RELEASED']);
  });

  it('per payee only: history with other payees is not a baseline (D25)', () => {
    // The org usually pays Café ~200; Textiles has no history of its own.
    const history = [200, 180, 220].map((n) => ({ payeeId: 'cafe', amount: usdc(n) }));
    const first = checkPayout(
      { payeeId: 'textiles', address: TEXTILES, amount: usdc(1200) },
      ctx({ history }),
    );
    expect(first.decision).toBe('ALLOW');
    expect(first.reasons.map((r) => r.code)).toEqual(['VERIFIED_MATCH', 'FIRST_PAYOUT']);
    expect(first.reasons[1]?.title).toBe('First payout to Textiles Sucre SRL');

    // Two payouts to this payee: still no amount signal, and no "first payout" note.
    const two = [100, 100].map((n) => ({ payeeId: 'textiles', amount: usdc(n) }));
    const r = checkPayout(
      { payeeId: 'textiles', address: TEXTILES, amount: usdc(5000) },
      ctx({ history: two }),
    );
    expect(r.decision).toBe('ALLOW');
    expect(r.reasons.map((x) => x.code)).toEqual(['VERIFIED_MATCH']);
  });

  it('from 1,000 USDC, a release takes two different approvers (D37)', () => {
    const history = [200, 180, 220].map((n) => ({ payeeId: 'textiles', amount: usdc(n) }));
    const row = { payeeId: 'textiles', address: TEXTILES, amount: usdc(2000) };
    const why = 'Annual prepayment, PO 2291 signed by the CFO';

    const one = checkPayout(row, ctx({ history, amountRelease: { by: 'Carla', why } }));
    expect(one.decision).toBe('HOLD');
    expect(one.reasons[0]?.code).toBe('AMOUNT_NEEDS_SECOND_APPROVER');
    expect(one.reasons[0]?.title).toBe('Approved by Carla, needs a second approver');

    // The same person twice, in any case or spacing, is still one person.
    const same = checkPayout(
      row,
      ctx({ history, amountRelease: { by: 'Carla', why, secondBy: ' carla ' } }),
    );
    expect(same.decision).toBe('HOLD');

    const two = checkPayout(
      row,
      ctx({ history, amountRelease: { by: 'Carla', why, secondBy: 'Mateo' } }),
    );
    expect(two.decision).toBe('ALLOW');
    expect(two.reasons[1]?.title).toBe('Unusual amount, released by Carla and Mateo');
  });

  it('a second approver never releases anything but the amount', () => {
    const r = checkPayout(
      { name: 'Textiles Sucre SRL', address: STRANGER, amount: usdc(5000) },
      ctx({ amountRelease: { by: 'Carla', why: 'trust me please', secondBy: 'Mateo' } }),
    );
    expect(r.decision).toBe('HOLD');
    expect(r.reasons[0]?.code).toBe('ADDRESS_NOT_VERIFIED');
  });

  it('releaseComplete: one approver is enough below 1,000 USDC', () => {
    expect(releaseComplete(usdc(999), { by: 'Carla', why: 'x' })).toBe(true);
    expect(releaseComplete(TWO_PERSON_RELEASE_MIN, { by: 'Carla', why: 'x' })).toBe(false);
    expect(
      releaseComplete(TWO_PERSON_RELEASE_MIN, { by: 'Carla', why: 'x', secondBy: 'Mateo' }),
    ).toBe(true);
  });

  it('a release never applies to anything but the amount', () => {
    const r = checkPayout(
      { name: 'Textiles Sucre SRL', address: STRANGER, amount: usdc(5) },
      ctx({ amountRelease: { by: 'Carla', why: 'trust me' } }),
    );
    expect(r.decision).toBe('HOLD');
  });
});

describe('checkPayout: cooling-off after an address change (D32)', () => {
  const HOURS = 3600;
  const OLD = a('5555500000000000000000000000000000077777');
  const changed = (method: 'signature' | 'manual', verifiedAt: number): Payee => ({
    ...textiles,
    verified: { address: TEXTILES, verifiedAt, method, previousAddress: OLD },
  });
  const row = { name: 'Textiles Sucre SRL', address: TEXTILES, amount: usdc(500) };

  it('holds the new address for 48 hours, then allows it', () => {
    const payees = [changed('signature', NOW), cafe];
    const early = checkPayout(row, ctx({ payees, now: NOW + 3 * HOURS }));
    expect(early.decision).toBe('HOLD');
    expect(early.reasons[0]?.code).toBe('ADDRESS_COOLING_OFF');
    expect(early.reasons[0]?.explanation).toMatch(/signatures from the old and new wallets/);
    expect(early.reasons[0]?.explanation).toMatch(
      /Payable from 17 Jan 2027, 08:00 UTC \(in about 45 hours\)\.$/,
    );

    const lastHour = checkPayout(row, ctx({ payees, now: NOW + 48 * HOURS - 1 }));
    expect(lastHour.reasons[0]?.explanation).toMatch(/08:00 UTC \(in about 1 hour\)\.$/);

    expect(checkPayout(row, ctx({ payees, now: NOW + 48 * HOURS })).decision).toBe('ALLOW');
  });

  it('states the payable time in UTC, rounded up to the minute', () => {
    expect(utcStamp(NOW)).toBe('15 Jan 2027, 08:00 UTC');
    expect(utcStamp(NOW + 1)).toBe('15 Jan 2027, 08:01 UTC');
    expect(utcStamp(Date.UTC(2027, 1, 3, 23, 59, 30) / 1000)).toBe('4 Feb 2027, 00:00 UTC');
  });

  it('applies to a manual re-verification too, and says so', () => {
    const r = checkPayout(row, ctx({ payees: [changed('manual', NOW), cafe] }));
    expect(r.decision).toBe('HOLD');
    expect(r.reasons[0]?.explanation).toMatch(/after a manual re-verification/);
  });

  it("never applies to a payee's first verification", () => {
    expect(checkPayout(row, ctx({ now: NOW + 1 })).decision).toBe('ALLOW');
  });

  it('cannot be released like an amount HOLD', () => {
    const r = checkPayout(
      row,
      ctx({
        payees: [changed('signature', NOW), cafe],
        amountRelease: { by: 'Carla', why: 'urgent' },
      }),
    );
    expect(r.decision).toBe('HOLD');
    expect(r.reasons[0]?.code).toBe('ADDRESS_COOLING_OFF');
  });

  it('the old address is no longer payable at all', () => {
    const r = checkPayout(
      { ...row, address: OLD },
      ctx({ payees: [changed('signature', NOW), cafe] }),
    );
    expect(r.decision).toBe('HOLD');
    expect(r.reasons[0]?.code).toBe('ADDRESS_NOT_VERIFIED');
  });

  it('a lookalike of the new address is still a BLOCK during cooling-off', () => {
    const r = checkPayout(
      { ...row, address: lookalikeOf(TEXTILES, 4, 4) },
      ctx({ payees: [changed('signature', NOW), cafe] }),
    );
    expect(r.decision).toBe('BLOCK');
  });
});

describe('checkPayout: payee reported a change as "not me" (D35)', () => {
  const frozen: Payee = { ...textiles, frozen: { at: NOW, alertToken: 't' } };
  const row = { name: 'Textiles Sucre SRL', address: TEXTILES, amount: usdc(500) };

  it('holds every payout, even to the verified address, and no release lifts it', () => {
    const r = checkPayout(
      row,
      ctx({ payees: [frozen, cafe], amountRelease: { by: 'Carla', why: 'urgent invoice' } }),
    );
    expect(r.decision).toBe('HOLD');
    expect(r.reasons[0]?.code).toBe('PAYEE_FROZEN');
  });

  it('a lookalike is still a BLOCK', () => {
    const r = checkPayout(
      { ...row, address: lookalikeOf(TEXTILES, 4, 4) },
      ctx({ payees: [frozen, cafe] }),
    );
    expect(r.decision).toBe('BLOCK');
  });

  it('after unfreezing, payouts are allowed again', () => {
    const r = checkPayout(row, ctx({ payees: [{ ...frozen, frozen: null }, cafe] }));
    expect(r.decision).toBe('ALLOW');
  });
});

describe('checkPayout: BLOCK (no override)', () => {
  it("a lookalike of the payee's own verified address, with recovery to the real one", () => {
    const look = lookalikeOf(TEXTILES, 4, 4);
    const r = checkPayout({ name: 'Textiles Sucre SRL', address: look, amount: usdc(500) }, ctx());
    expect(r.decision).toBe('BLOCK');
    expect(r.reasons[0]?.evidence?.kind).toBe('lookalike');
    expect(r.recoverTo).toEqual({
      payeeId: 'textiles',
      name: 'Textiles Sucre SRL',
      address: TEXTILES,
    });
    // Business wording: the legitimate path is the two-key change, not "add a contact".
    expect(r.reasons[0]?.explanation).toMatch(
      /ask them to approve the change from their verified wallet\.$/,
    );
    expect(r.reasons[0]?.explanation).not.toMatch(/contact/);
  });

  it('a lookalike of ANY verified payee beats HOLD, even under an unknown or unverified name', () => {
    const look = lookalikeOf(CAFE, 3, 4);
    for (const name of ['Nobody SA', 'Logística Oruro']) {
      const r = checkPayout({ name, address: look, amount: usdc(5) }, ctx());
      expect(r.decision).toBe('BLOCK');
      expect(r.recoverTo?.name).toBe('Café Yungas');
    }
  });

  it('structural problems: zero, token contract, the payer, bad checksum, wrong chain, zero amount', () => {
    const rows = [
      { address: zeroAddress, amount: usdc(5) },
      { address: CANONICAL_USDC.address, amount: usdc(5) },
      { address: USER, amount: usdc(5) },
      { address: flipFirstLetterCase(TEXTILES), amount: usdc(5) },
      { address: TEXTILES, amount: usdc(5), chainId: 8453 },
      { address: TEXTILES, amount: 0n },
    ];
    for (const row of rows) {
      expect(checkPayout({ name: 'Textiles Sucre SRL', ...row }, ctx()).decision).toBe('BLOCK');
    }
  });
});

/** Flipping the case of any letter in an EIP-55 address makes its checksum invalid. */
function flipFirstLetterCase(address: Address): string {
  const i = [...address].findIndex((c, idx) => idx > 1 && /[a-fA-F]/.test(c));
  const c = address[i] ?? '';
  const flipped = c === c.toLowerCase() ? c.toUpperCase() : c.toLowerCase();
  return address.slice(0, i) + flipped + address.slice(i + 1);
}
