import { describe, expect, it } from 'vitest';
import { a, lookalikeOf, SISTER } from '@/test/builders';
import {
  addressFingerprint,
  FINGERPRINT_CELLS,
  FINGERPRINT_EXCLUDED_HUES,
  FINGERPRINT_HUES,
} from './fingerprint';

const same = (x: ReturnType<typeof addressFingerprint>, y: typeof x) =>
  x.every((c, i) => c.hue === y[i]?.hue && c.step === y[i]?.step);

describe('addressFingerprint (D36)', () => {
  it('is stable and ignores letter case', () => {
    const f = addressFingerprint(SISTER);
    expect(f).toHaveLength(FINGERPRINT_CELLS);
    expect(addressFingerprint(SISTER)).toEqual(f);
    expect(addressFingerprint(SISTER.toLowerCase() as typeof SISTER)).toEqual(f);
  });

  it('lookalikes that share the start and end look completely different', () => {
    const real = addressFingerprint(SISTER);
    for (const [p, s] of [
      [4, 4],
      [6, 6],
      [3, 5],
    ] as const) {
      const fake = addressFingerprint(lookalikeOf(SISTER, p, s));
      expect(same(real, fake)).toBe(false);
      // Not just one cell: most of the row changes.
      const differing = real.filter((c, i) => c.hue !== fake[i]?.hue || c.step !== fake[i]?.step);
      expect(differing.length).toBeGreaterThanOrEqual(5);
    }
  });

  it('uses the whole palette across many addresses', () => {
    const hues = new Set<string>();
    for (let i = 0; i < 50; i++) {
      for (const c of addressFingerprint(a(i.toString(16).padStart(40, '0')))) hues.add(c.hue);
    }
    expect(hues.size).toBe(FINGERPRINT_HUES.length);
  });

  it('never uses a status color or the brand color', () => {
    for (const h of FINGERPRINT_EXCLUDED_HUES) {
      expect(FINGERPRINT_HUES as readonly string[]).not.toContain(h);
    }
  });
});
