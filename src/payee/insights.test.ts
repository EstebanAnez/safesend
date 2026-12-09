import { describe, expect, it } from 'vitest';
import { reasonLabel, summarizeDecisions } from './insights';
import type { AuditEvent } from './types';

let n = 0;
function decision(
  at: number,
  d: 'ALLOW' | 'HOLD' | 'BLOCK',
  reasons: string,
  extra: Record<string, string> = {},
): AuditEvent {
  n += 1;
  return {
    id: `e${n}`,
    orgId: 'org',
    at,
    kind: 'payout-decision',
    summary: '',
    engineVersion: 'test',
    data: {
      source: 'dashboard',
      decision: d,
      name: 'Café Yungas',
      address: '0x',
      amountUsdc: '250',
      memo: '',
      reasons,
      ...extra,
    },
  };
}

describe('summarizeDecisions (D38)', () => {
  it('counts decisions and sources, and ignores other audit entries', () => {
    const events: AuditEvent[] = [
      decision(10, 'ALLOW', 'VERIFIED_MATCH'),
      decision(20, 'HOLD', 'ADDRESS_NOT_VERIFIED', { source: 'api' }),
      decision(30, 'BLOCK', 'LOOKALIKE VERIFIED_MATCH'),
      { ...decision(40, 'ALLOW', ''), kind: 'payee-verified' },
    ];
    const s = summarizeDecisions(events);
    expect(s.checks).toBe(3);
    expect(s.counts).toEqual({ ALLOW: 1, HOLD: 1, BLOCK: 1 });
    expect(s.sources).toEqual({ dashboard: 2, api: 1 });
    expect(s.firstAt).toBe(10);
    expect(s.lastAt).toBe(30);
  });

  it('ranks the deciding reason (the first code), merging both lookalike codes', () => {
    const s = summarizeDecisions([
      decision(1, 'BLOCK', 'LOOKALIKE'),
      decision(2, 'BLOCK', 'LOOKALIKE_HIGH_CONFIDENCE'),
      decision(3, 'HOLD', 'AMOUNT_UNUSUAL'),
      decision(4, 'HOLD', 'PAYEE_UNKNOWN'),
      decision(5, 'HOLD', 'PAYEE_UNKNOWN'),
    ]);
    expect(s.stopReasons).toEqual([
      { label: 'Lookalike of a verified payee', decision: 'BLOCK', count: 2 },
      { label: 'Unknown payee', decision: 'HOLD', count: 2 },
      { label: 'Unusual amount', decision: 'HOLD', count: 1 },
    ]);
  });

  it('lists the newest holds and blocks first, up to the limit', () => {
    const s = summarizeDecisions(
      [
        decision(1, 'HOLD', 'PAYEE_UNKNOWN', { name: 'A' }),
        decision(3, 'BLOCK', 'ZERO_ADDRESS', { name: 'C' }),
        decision(2, 'ALLOW', 'VERIFIED_MATCH', { name: 'B' }),
        decision(4, 'HOLD', 'AMOUNT_UNUSUAL', { name: 'D' }),
      ],
      2,
    );
    expect(s.recentStops.map((r) => [r.name, r.reason])).toEqual([
      ['D', 'Unusual amount'],
      ['C', 'The zero address'],
    ]);
  });

  it('an empty log has nothing to show', () => {
    const s = summarizeDecisions([]);
    expect(s.checks).toBe(0);
    expect(s.firstAt).toBeNull();
    expect(s.stopReasons).toEqual([]);
  });

  it('an unknown code is shown as itself', () => {
    expect(reasonLabel('SOMETHING_NEW')).toBe('SOMETHING_NEW');
  });
});
