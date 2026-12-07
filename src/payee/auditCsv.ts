import type { AuditEvent } from './types';

/**
 * The audit log as CSV (D29). Every field is quoted, and a cell that starts
 * with = + - @ (or a tab/CR) gets a leading ' so a spreadsheet never runs a
 * payee name or memo as a formula (CSV injection).
 */
const FIELDS = [
  'time_utc',
  'kind',
  'payee_id',
  'summary',
  'data',
  'engine_version',
  'event_id',
] as const;

export function auditToCsv(events: readonly AuditEvent[]): string {
  const lines = [FIELDS.join(',')];
  for (const e of events) {
    const data = Object.entries(e.data)
      .map(([k, v]) => `${k}=${v}`)
      .join('; ');
    lines.push(
      [
        new Date(e.at * 1000).toISOString(),
        e.kind,
        e.payeeId ?? '',
        e.summary,
        data,
        e.engineVersion,
        e.id,
      ]
        .map(cell)
        .join(','),
    );
  }
  return `${lines.join('\r\n')}\r\n`;
}

function cell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}
