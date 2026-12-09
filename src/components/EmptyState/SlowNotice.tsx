'use client';

import { useEffect, useState } from 'react';
import { Text } from '@coinbase/cds-web/typography';

export const SLOW_AFTER_MS = 3_000;

/** Render next to a spinner: after a few seconds it admits the wait, so nobody stares at a wheel. */
export function SlowNotice() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setSlow(true), SLOW_AFTER_MS);
    return () => clearTimeout(id);
  }, []);
  return (
    // Always in the page, so a screen reader hears the text arrive.
    <div role="status">
      {slow && (
        <Text as="p" font="label2" color="fgMuted">
          Still waiting for SafeSend’s server. The connection may be slow.
        </Text>
      )}
    </div>
  );
}
