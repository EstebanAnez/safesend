import { HStack } from '@coinbase/cds-web/layout';
import { NavLink } from '@/components/AppHeader/NavLink';

const LINKS = [
  { href: '/business/scan', label: 'Wallet scan' },
  { href: '/business/api', label: 'API' },
  { href: '/business/present', label: 'Present' },
] as const;

/** The smaller Payee Check pages. The main ones are in the header. */
export function BusinessNav() {
  return (
    <HStack as="nav" aria-label="More tools" gap={3} flexWrap="wrap">
      {LINKS.map((l) => (
        <NavLink key={l.href} {...l} tall />
      ))}
    </HStack>
  );
}
