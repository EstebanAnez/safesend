import { describe, expect, it } from 'vitest';
import { DEMO_ATTACK, DEMO_ORG, DEMO_PAYEES, verifiedAddress } from '@/fixtures/payeeDemo';
import { DEFAULT_RISK_CONFIG } from '@/risk/config';
import { checkAddress } from './addressCheck';

const ctx = {
  org: DEMO_ORG,
  payees: DEMO_PAYEES,
  history: [],
  config: DEFAULT_RISK_CONFIG,
  now: 1_797_000_000,
};

describe('checkAddress', () => {
  it("allows a payee's verified address, in any letter case", () => {
    const r = checkAddress(`  ${verifiedAddress('textiles-sucre').toLowerCase()} `, ctx);
    expect(r.decision).toBe('ALLOW');
    expect(r.payee?.name).toBe('Textiles Sucre SRL');
  });

  it('blocks a lookalike, with the comparison and the real address', () => {
    const r = checkAddress(DEMO_ATTACK.textilesLookalike, ctx);
    expect(r.decision).toBe('BLOCK');
    expect(r.reasons[0]?.evidence?.kind).toBe('lookalike');
    expect(r.recoverTo?.address).toBe(verifiedAddress('textiles-sucre'));
  });

  it('holds an unknown address, and never quotes a name nobody typed', () => {
    const r = checkAddress(DEMO_ATTACK.cafeEmailedWallet, ctx);
    expect(r.decision).toBe('HOLD');
    expect(r.reasons[0]?.title).toBe('No payee has verified this address');
    expect(r.reasons[0]?.explanation).not.toContain('""');
  });

  it.each(['hello', '0x123', `${verifiedAddress('textiles-sucre').slice(0, -1)}`])(
    'blocks %s, which is not an address',
    (input) => {
      const r = checkAddress(input, ctx);
      expect(r.decision).toBe('BLOCK');
      expect(r.recoverTo).toBeNull();
    },
  );
});
