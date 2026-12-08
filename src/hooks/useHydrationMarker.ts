'use client';

import { useEffect, useState } from 'react';

/**
 * Props for an interactive page's root: `data-awaits-hydration` is rendered on
 * the server and removed once this component's effects run in the browser.
 * The e2e fixture waits until no such element remains, because the root
 * layout can finish hydrating before the page does; typing into a controlled
 * field in that gap is lost when React hydrates it.
 */
export function useHydrationMarker(): { 'data-awaits-hydration'?: '' } {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  return hydrated ? {} : { 'data-awaits-hydration': '' };
}
