import { describe, expect, it } from 'vitest';
import type { CheckResultJson } from '@/payee/views';
import { DECISION_LABEL } from '@/components/DecisionBadge/decisionLabel';
import { decisionLabel, decisionLine } from './decisionTag';

const VERIFIED = '0x1111111111111111111111111111111111111111';
const OTHER = '0x2222222222222222222222222222222222222222';

function result(over: Partial<CheckResultJson> & Pick<CheckResultJson, 'decision'>, code: string) {
  return {
    reasons: [{ code, severity: 'info', title: 't', explanation: 'e' }],
    payee: { id: 'p', name: 'P' },
    verifiedAddress: VERIFIED,
    verifiedAt: 1,
    verificationMethod: 'signature',
    recoverTo: null,
    ...over,
  } as CheckResultJson;
}

describe('decision labels (VOICE.md)', () => {
  it('names each payout decision, with HOLD as Needs approval', () => {
    expect(decisionLabel('ALLOW')).toBe('Verified payee');
    expect(decisionLabel('HOLD')).toBe('Needs approval');
    expect(decisionLabel('BLOCK')).toBe('Do not send');
  });
});

describe('decisionLine: the VOICE.md line only where it is true', () => {
  it('ALLOW says "signed by the owner" only for a signature', () => {
    expect(decisionLine(result({ decision: 'ALLOW' }, 'VERIFIED_MATCH'), VERIFIED)).toBe(
      DECISION_LABEL.ALLOW.line,
    );
    for (const method of ['manual', 'seeded'] as const) {
      const line = decisionLine(
        result({ decision: 'ALLOW', verificationMethod: method }, 'VERIFIED_MATCH'),
        VERIFIED,
      );
      expect(line).toMatch(/not signed by the owner/);
    }
  });

  it('HOLD names an approver only for a changed address or an unusual amount', () => {
    for (const code of ['ADDRESS_NOT_VERIFIED', 'AMOUNT_UNUSUAL']) {
      expect(decisionLine(result({ decision: 'HOLD' }, code), OTHER)).toBe(
        DECISION_LABEL.HOLD.line,
      );
    }
    for (const code of ['PAYEE_UNKNOWN', 'PAYEE_UNVERIFIED']) {
      expect(decisionLine(result({ decision: 'HOLD' }, code), OTHER)).toBeNull();
    }
  });

  it('BLOCK says "not the payee you verified" only when the address differs', () => {
    expect(decisionLine(result({ decision: 'BLOCK' }, 'LOOKALIKE'), OTHER)).toBe(
      DECISION_LABEL.BLOCK.line,
    );
    expect(
      decisionLine(result({ decision: 'BLOCK', verifiedAddress: null }, 'ZERO_ADDRESS'), OTHER),
    ).toBe(DECISION_LABEL.BLOCK.line);
    expect(decisionLine(result({ decision: 'BLOCK' }, 'INVALID_AMOUNT'), OTHER)).toBeNull();
    expect(
      decisionLine(result({ decision: 'BLOCK' }, 'WRONG_TOKEN'), VERIFIED.toUpperCase()),
    ).toBeNull();
  });

  it('holds an approval cannot clear get their own line, and cooling-off says when (UTC)', () => {
    const hold = (code: string) => result({ decision: 'HOLD' }, code);
    const at = Date.UTC(2027, 0, 17, 8, 0) / 1000;
    expect(decisionLine(hold('ADDRESS_COOLING_OFF'), VERIFIED, at)).toBe(
      "New address. Payable from 17 Jan 2027, 08:00 UTC if the payee doesn't report it.",
    );
    expect(decisionLine(hold('ADDRESS_COOLING_OFF'), VERIFIED)).toMatch(
      /48 hours after the change/,
    );
    expect(decisionLine(hold('AMOUNT_NEEDS_SECOND_APPROVER'), VERIFIED)).toMatch(/second teammate/);
    expect(decisionLine(hold('PAYEE_FROZEN'), VERIFIED)).toMatch(/wasn't them/);
    // None of them claims a teammate or the old wallet can approve it.
    for (const code of ['ADDRESS_COOLING_OFF', 'PAYEE_FROZEN']) {
      expect(decisionLine(hold(code), VERIFIED)).not.toBe(DECISION_LABEL.HOLD.line);
    }
  });
});
