import { AMOUNT_ERROR_TEXT, parseUsdcAmount } from '@/lib/amount';

/**
 * Payout batch CSV (D29): columns name, address, amount (USDC), memo.
 * - The first row is a header; column names are matched loosely
 *   ("Amount (USDC)", "amount_usdc", "Wallet address" all work).
 * - RFC 4180 quoting (commas and quotes inside "…"), CRLF or LF, and the
 *   byte-order mark Excel adds are all handled.
 * - Every problem is reported with its line number, so the payer can fix the
 *   sheet; bad rows never become payouts.
 * Pure: no I/O.
 */

export const MAX_ROWS = 500;

export interface CsvPayoutRow {
  /** 1-based line in the file (the header is line 1). */
  line: number;
  name: string;
  address: string;
  /** USDC base units (6 decimals). */
  amount: bigint;
  memo: string;
}

export interface CsvProblem {
  line: number;
  message: string;
}

export interface CsvParseResult {
  rows: CsvPayoutRow[];
  problems: CsvProblem[];
}

type Column = 'name' | 'address' | 'amount' | 'memo';

function columnFor(header: string): Column | null {
  const h = header
    .trim()
    .toLowerCase()
    .replace(/[^a-z]/g, '');
  if (['name', 'payee', 'payeename', 'vendor', 'recipient', 'recipientname'].includes(h))
    return 'name';
  if (['address', 'wallet', 'walletaddress', 'recipientaddress', 'payeeaddress'].includes(h))
    return 'address';
  if (['amount', 'amountusdc', 'usdc'].includes(h)) return 'amount';
  if (['memo', 'note', 'reference', 'description', 'invoice'].includes(h)) return 'memo';
  return null;
}

/** Split CSV text into records of fields (RFC 4180). */
export function splitCsv(text: string): string[][] {
  const records: string[][] = [];
  let field = '';
  let record: string[] = [];
  let quoted = false;
  const src = text.replace(/^﻿/, '');
  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i += 1;
        } else quoted = false;
      } else field += ch;
      continue;
    }
    if (ch === '"') quoted = true;
    else if (ch === ',') {
      record.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i += 1;
      record.push(field);
      records.push(record);
      record = [];
      field = '';
    } else field += ch;
  }
  if (field.length > 0 || record.length > 0) {
    record.push(field);
    records.push(record);
  }
  return records;
}

export function parsePayoutCsv(text: string): CsvParseResult {
  const records = splitCsv(text);
  const problems: CsvProblem[] = [];
  const rows: CsvPayoutRow[] = [];
  const header = records[0];
  if (!header || header.every((h) => h.trim() === '')) {
    return {
      rows,
      problems: [
        { line: 1, message: 'The file is empty. Add a header row: name, address, amount, memo.' },
      ],
    };
  }

  const index: Partial<Record<Column, number>> = {};
  header.forEach((h, i) => {
    const col = columnFor(h);
    if (col && index[col] === undefined) index[col] = i;
  });
  const missing = (['name', 'address', 'amount'] as const).filter((c) => index[c] === undefined);
  if (missing.length > 0) {
    return {
      rows,
      problems: [
        {
          line: 1,
          message: `The header row needs ${missing.join(', ')} columns (found: ${
            header
              .map((h) => h.trim())
              .filter(Boolean)
              .join(', ') || 'none'
          }).`,
        },
      ],
    };
  }

  const cell = (record: string[], col: Column) => {
    const i = index[col];
    return i === undefined ? '' : (record[i] ?? '').trim();
  };

  for (let r = 1; r < records.length; r += 1) {
    const record = records[r] ?? [];
    const line = r + 1;
    if (record.every((f) => f.trim() === '')) continue; // blank line
    if (rows.length + problems.length >= MAX_ROWS) {
      problems.push({
        line,
        message: `Only the first ${MAX_ROWS} rows are checked. Split the file.`,
      });
      break;
    }
    const name = cell(record, 'name');
    const address = cell(record, 'address');
    const amountRaw = cell(record, 'amount').replace(/\s*usdc\s*$/i, '');
    if (!name) {
      problems.push({ line, message: 'Missing the payee name.' });
      continue;
    }
    if (!address) {
      problems.push({ line, message: `Missing the address for ${name}.` });
      continue;
    }
    const amount = parseUsdcAmount(amountRaw);
    if (!amount.ok) {
      problems.push({ line, message: `${name}: ${AMOUNT_ERROR_TEXT[amount.error]}` });
      continue;
    }
    rows.push({ line, name, address, amount: amount.value, memo: cell(record, 'memo') });
  }
  if (rows.length === 0 && problems.length === 0) {
    problems.push({ line: 2, message: 'No payout rows found under the header.' });
  }
  return { rows, problems };
}
