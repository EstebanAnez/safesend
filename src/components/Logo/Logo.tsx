import Image from 'next/image';
import { Text } from '@coinbase/cds-web/typography';

/** The lockup's viewBox is 4448 x 1000. */
const RATIO = 4448 / 1000;

interface LogoProps {
  /** The surface the logo sits on: "light" uses ink and teal, "dark" uses white and aqua. */
  variant?: 'light' | 'dark';
  /** Height in px. The width follows the lockup's proportions. */
  height?: number;
}

/**
 * The SafeSend lockup (SafeSend-brand/README.md). The only place the logo files
 * are referenced, so every page shows the same, unaltered mark.
 */
export function Logo({ variant = 'light', height = 28 }: LogoProps) {
  return (
    <Image
      src={variant === 'dark' ? '/brand/safesend-lockup-white.svg' : '/brand/safesend-lockup.svg'}
      alt="SafeSend"
      width={Math.round(height * RATIO)}
      height={height}
      priority
      unoptimized
    />
  );
}

/**
 * The name as live text in a heading: "Safe" in the text color and "Send" in the
 * brand color (teal on light, aqua on dark), as VOICE.md asks. Screen readers read
 * one word.
 */
export function BrandName() {
  return (
    <>
      Safe
      <Text as="span" font="inherit" color="fgPrimary">
        Send
      </Text>
    </>
  );
}
