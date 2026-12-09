'use client';

import { useEffect, useState } from 'react';
import type { Address } from 'viem';

/**
 * Basenames for a set of addresses (D39), from /api/names. Display only: a
 * missing or failed lookup is simply "no name", never an error on screen.
 */
export function useBasenames(addresses: readonly Address[]): ReadonlyMap<string, string> {
  const [names, setNames] = useState<ReadonlyMap<string, string>>(new Map());
  // A stable key, so a re-render with the same addresses doesn't refetch.
  const key = [...new Set(addresses.map((a) => a.toLowerCase()))].sort().join(',');

  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    const query = key
      .split(',')
      .slice(0, 25)
      .map((a) => `address=${a}`)
      .join('&');
    fetch(`/api/names?${query}`, { signal: controller.signal })
      .then((res) =>
        res.ok ? (res.json() as Promise<{ names: Record<string, string | null> }>) : null,
      )
      .then((body) => {
        if (!body) return;
        const found = new Map<string, string>();
        for (const [a, n] of Object.entries(body.names)) if (n) found.set(a.toLowerCase(), n);
        setNames(found);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [key]);

  return names;
}
