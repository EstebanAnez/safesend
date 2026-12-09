'use client';

import { memo } from 'react';
import { HStack } from '@coinbase/cds-web/layout';
import { useTheme } from '@coinbase/cds-web/hooks/useTheme';
import type { Address } from 'viem';
import { addressFingerprint, FINGERPRINT_BORDER_STEP, needsBorder } from '@/risk/fingerprint';

interface Props {
  address: Address;
  /** Cell size in px. */
  size?: number;
}

/**
 * The address's visual fingerprint (D36): CDS spectrum colors, so it follows
 * light and dark mode. Decorative for assistive tech: the address text next
 * to it carries the information, and color is never the only signal.
 */
export const AddressFingerprint = memo(function AddressFingerprint({ address, size = 10 }: Props) {
  const theme = useTheme();
  return (
    <HStack gap={0} aria-hidden="true" borderRadius={100} overflow="hidden" flexShrink={0}>
      {addressFingerprint(address).map((cell, i) => (
        <span
          key={i}
          style={{
            display: 'block',
            width: size,
            height: size,
            backgroundColor: `rgb(${theme.spectrum[`${cell.hue}${cell.step}`]})`,
            // The lightest step is under 3:1 against the page: outline it in the same hue.
            boxShadow: needsBorder(cell.step)
              ? `inset 0 0 0 1px rgb(${theme.spectrum[`${cell.hue}${FINGERPRINT_BORDER_STEP}`]})`
              : undefined,
          }}
        />
      ))}
    </HStack>
  );
});
