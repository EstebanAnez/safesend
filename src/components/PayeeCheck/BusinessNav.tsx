'use client';

import NextLink from 'next/link';
import { usePathname } from 'next/navigation';
import { HStack } from '@coinbase/cds-web/layout';
import { Text } from '@coinbase/cds-web/typography';

const LINKS = [
  { href: '/business', label: 'Payees' },
  { href: '/business/payouts', label: 'Payouts' },
  { href: '/business/insights', label: 'Risk dashboard' },
  { href: '/business/audit', label: 'Audit log' },
  { href: '/business/scan', label: 'Wallet scan' },
  { href: '/business/api', label: 'API' },
  { href: '/business/present', label: 'Present' },
] as const;

/** Payee Check sections. The current page is marked for assistive tech, not only by color. */
export function BusinessNav() {
  const path = usePathname();
  return (
    <HStack as="nav" aria-label="Payee Check" gap={3} flexWrap="wrap">
      {LINKS.map((l) => {
        const current = path === l.href;
        return (
          <NextLink key={l.href} href={l.href} aria-current={current ? 'page' : undefined}>
            <Text
              as="span"
              font={current ? 'headline' : 'body'}
              color={current ? 'fg' : 'fgPrimary'}
              underline={!current}
            >
              {l.label}
            </Text>
          </NextLink>
        );
      })}
    </HStack>
  );
}
