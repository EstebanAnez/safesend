import { describe, expect, it } from 'vitest';
import { MAX_ROWS, parsePayoutCsv, splitCsv } from './csv';

const A = '0x0B49aC7f02B9E0Ac0a8B1D1d6bA4E9B1c0D45bBA';

describe('splitCsv', () => {
  it('handles quotes, escaped quotes, commas inside quotes, CRLF and a BOM', () => {
    expect(splitCsv('﻿a,"b, c","say ""hi"""\r\n1,2,3\n')).toEqual([
      ['a', 'b, c', 'say "hi"'],
      ['1', '2', '3'],
    ]);
  });
});

describe('parsePayoutCsv', () => {
  it('reads rows with loose header names and amounts in USDC', () => {
    const r = parsePayoutCsv(
      `Payee name,Wallet address,Amount (USDC),Invoice\nTextiles Sucre SRL,${A},1200.5,INV-1\n"Café Yungas, SA",${A},250 USDC,\n`,
    );
    expect(r.problems).toEqual([]);
    expect(r.rows).toEqual([
      { line: 2, name: 'Textiles Sucre SRL', address: A, amount: 1_200_500_000n, memo: 'INV-1' },
      { line: 3, name: 'Café Yungas, SA', address: A, amount: 250_000_000n, memo: '' },
    ]);
  });

  it('reports each bad row with its line, and never turns it into a payout', () => {
    const r = parsePayoutCsv(
      `name,address,amount\nTextiles,${A},abc\n,${A},5\nCafé,,5\nOruro,${A},1.1234567\n\nOk,${A},10\n`,
    );
    expect(r.rows.map((x) => x.name)).toEqual(['Ok']);
    expect(r.problems).toEqual([
      { line: 2, message: 'Textiles: Use numbers only, for example 50 or 12.5.' },
      { line: 3, message: 'Missing the payee name.' },
      { line: 4, message: 'Missing the address for Café.' },
      { line: 5, message: 'Oruro: USDC has at most 6 decimal places.' },
    ]);
  });

  it('explains a missing header column or an empty file', () => {
    expect(parsePayoutCsv('name,amount\nA,1').problems[0]?.message).toMatch(
      /needs address columns/,
    );
    expect(parsePayoutCsv('').problems[0]?.message).toMatch(/file is empty/);
    expect(parsePayoutCsv('name,address,amount\n').problems[0]?.message).toMatch(/No payout rows/);
  });

  it(`caps a batch at ${MAX_ROWS} rows`, () => {
    const body = Array.from({ length: MAX_ROWS + 5 }, (_, i) => `P${i},${A},1`).join('\n');
    const r = parsePayoutCsv(`name,address,amount\n${body}`);
    expect(r.rows).toHaveLength(MAX_ROWS);
    expect(r.problems.at(-1)?.message).toMatch(/Only the first 500 rows/);
  });
});
