import { describe, expect, it } from 'vitest';
import { auditToCsv } from './auditCsv';
import type { AuditEvent } from './types';

const event = (over: Partial<AuditEvent>): AuditEvent => ({
  id: 'e1',
  orgId: 'o',
  at: 1_800_000_000,
  kind: 'payout-decision',
  summary: 'BLOCK: 1,200 USDC to Textiles',
  data: { decision: 'BLOCK', memo: 'INV, "1041"' },
  engineVersion: 'safesend-engine/1.2',
  ...over,
});

describe('auditToCsv', () => {
  it('quotes every field, escapes quotes and writes ISO times', () => {
    const csv = auditToCsv([event({})]);
    const [header, row] = csv.trim().split('\r\n');
    expect(header).toBe('time_utc,kind,payee_id,summary,data,engine_version,event_id');
    expect(row).toBe(
      '"2027-01-15T08:00:00.000Z","payout-decision","","BLOCK: 1,200 USDC to Textiles","decision=BLOCK; memo=INV, ""1041""","safesend-engine/1.2","e1"',
    );
  });

  it('neutralises spreadsheet formulas (CSV injection)', () => {
    const csv = auditToCsv([
      event({ summary: '=HYPERLINK("http://evil","click")', payeeId: '+1' }),
    ]);
    expect(csv).toContain(`"'=HYPERLINK(""http://evil"",""click"")"`);
    expect(csv).toContain(`"'+1"`);
  });
});
