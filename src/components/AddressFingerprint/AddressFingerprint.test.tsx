import { defaultTheme } from '@coinbase/cds-web/themes/defaultTheme';
import { describe, expect, it } from 'vitest';
import {
  FINGERPRINT_BORDER_STEP,
  FINGERPRINT_HUES,
  FINGERPRINT_STEPS,
  needsBorder,
} from '@/risk/fingerprint';

/** WCAG relative luminance of an "r,g,b" spectrum value. */
function luminance(rgb: string): number {
  const [r = 0, g = 0, b = 0] = rgb
    .split(',')
    .map(Number)
    .map((v) => v / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** Page backgrounds: CDS defaults and the brand's surface and ink. */
const BACKGROUNDS = {
  light: ['255,255,255', '243,246,245'],
  dark: ['10,11,13', '10,26,31'],
};

describe('fingerprint contrast (D36, WCAG 1.4.11: 3:1 for graphics)', () => {
  for (const mode of ['light', 'dark'] as const) {
    const spectrum = mode === 'light' ? defaultTheme.lightSpectrum : defaultTheme.darkSpectrum;
    it(`every cell, or its border, stands out from the page in ${mode} mode`, () => {
      for (const hue of FINGERPRINT_HUES) {
        for (const step of FINGERPRINT_STEPS) {
          const edge = needsBorder(step)
            ? spectrum[`${hue}${FINGERPRINT_BORDER_STEP}`]
            : spectrum[`${hue}${step}`];
          for (const bg of BACKGROUNDS[mode]) {
            expect(contrast(edge, bg), `${mode} ${hue}${step} on ${bg}`).toBeGreaterThanOrEqual(3);
          }
        }
      }
    });
  }
});
