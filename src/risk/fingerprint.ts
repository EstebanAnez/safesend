import { keccak256 } from 'viem';
import type { Address, Hex } from 'viem';

/**
 * Visual address fingerprint (D36): a row of colored cells derived from a hash
 * of the WHOLE address. A lookalike is built to match the first and last
 * characters people check; its hash shares nothing with the real one, so its
 * fingerprint looks completely different at a glance.
 *
 * It is a recognition aid, never a trust signal: it is always shown next to
 * the address and the decision, and is hidden from screen readers (the text
 * already carries the information).
 */

/**
 * Only hues that mean nothing else on screen. Green, red, yellow (amber),
 * orange and chartreuse read as Allow, Warn or Block, and teal is the brand,
 * so a mostly green fingerprint on a blocked row could read as "safe".
 */
export const FINGERPRINT_HUES = ['blue', 'indigo', 'purple', 'pink'] as const;
/** Hues a fingerprint must never use (status colors and the brand color). */
export const FINGERPRINT_EXCLUDED_HUES = [
  'green',
  'red',
  'yellow',
  'orange',
  'chartreuse',
  'teal',
] as const;
export const FINGERPRINT_STEPS = [30, 50, 70] as const;
/**
 * The lightest step is below 3:1 against the page in both color schemes, so
 * those cells get a 1 px border in the same hue at this step (5.4:1 or more).
 */
export const FINGERPRINT_BORDER_STEP = 70;
export const needsBorder = (step: (typeof FINGERPRINT_STEPS)[number]) =>
  step === FINGERPRINT_STEPS[0];
export const FINGERPRINT_CELLS = 8;

export interface FingerprintCell {
  hue: (typeof FINGERPRINT_HUES)[number];
  step: (typeof FINGERPRINT_STEPS)[number];
}

/** 8 cells x 12 colors: about 4.3e8 fingerprints. Case-insensitive, like addresses. */
export function addressFingerprint(address: Address): FingerprintCell[] {
  const hash = keccak256(address.toLowerCase() as Hex).slice(2);
  return Array.from({ length: FINGERPRINT_CELLS }, (_, i) => {
    const hueByte = parseInt(hash.slice(i * 4, i * 4 + 2), 16);
    const stepByte = parseInt(hash.slice(i * 4 + 2, i * 4 + 4), 16);
    return {
      hue: FINGERPRINT_HUES[hueByte % FINGERPRINT_HUES.length] ?? 'blue',
      step: FINGERPRINT_STEPS[stepByte % FINGERPRINT_STEPS.length] ?? 50,
    };
  });
}
