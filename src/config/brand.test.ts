import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BRAND, BRAND_CSS_VAR, rgb } from './brand';

const css = readFileSync(join(process.cwd(), 'SafeSend-brand', 'brand-tokens.css'), 'utf8');

describe('brand colors', () => {
  it.each(Object.keys(BRAND) as (keyof typeof BRAND)[])('%s matches brand-tokens.css', (key) => {
    const match = css.match(new RegExp(`${BRAND_CSS_VAR[key]}:\\s*(#[0-9A-Fa-f]{6})`));
    expect(match?.[1]?.toUpperCase()).toBe(BRAND[key]);
  });

  it('converts hex to the rgb strings CDS themes use', () => {
    expect(rgb('#007A75')).toBe('rgb(0,122,117)');
    expect(rgb('#007A75', 0.4)).toBe('rgba(0,122,117,0.4)');
  });
});
