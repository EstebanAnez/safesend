'use client';

import type { ReactNode } from 'react';
import NextLink from 'next/link';
import { HStack } from '@coinbase/cds-web/layout';
import { Tag } from '@coinbase/cds-web/tag';
import { useColorScheme } from '@/app/providers';
import { Logo } from '@/components/Logo/Logo';
import { ColorSchemeToggle } from './ColorSchemeToggle';
import { NavLink } from './NavLink';
import { MAIN_LINKS } from './navLinks';
import { PhoneMenu } from './PhoneMenu';

interface Props {
  /** Off on the vendor's pages (verify, change, alert): the payer's links aren't theirs. */
  nav?: boolean;
  /** Where the wallet button goes once browser wallets land (D41). */
  wallet?: ReactNode;
}

export function AppHeader({ nav = true, wallet }: Props) {
  const { colorScheme } = useColorScheme();
  return (
    <HStack
      as="header"
      alignItems="center"
      justifyContent="space-between"
      gap={2}
      paddingX={{ base: 2, tablet: 3, desktop: 3 }}
      paddingY={2}
      borderedBottom
    >
      <HStack alignItems="center" gap={1.5}>
        {/* The logo's alt text ("SafeSend") names the link. */}
        <NextLink href="/" style={{ display: 'flex', alignItems: 'center', minHeight: 44 }}>
          <Logo variant={colorScheme} />
        </NextLink>
        <Tag colorScheme="gray">Testnet</Tag>
      </HStack>
      {nav ? (
        <>
          <HStack
            as="nav"
            aria-label="Main"
            gap={{ base: 2, desktop: 3 }}
            alignItems="center"
            display={{ base: 'none', tablet: 'flex', desktop: 'flex' }}
          >
            {MAIN_LINKS.map((l) => (
              <NavLink key={l.href} {...l} />
            ))}
          </HStack>
          <HStack gap={1} alignItems="center">
            {wallet}
            <HStack display={{ base: 'none', tablet: 'flex', desktop: 'flex' }}>
              <ColorSchemeToggle />
            </HStack>
            <HStack display={{ base: 'flex', tablet: 'none', desktop: 'none' }}>
              <PhoneMenu />
            </HStack>
          </HStack>
        </>
      ) : (
        <ColorSchemeToggle />
      )}
    </HStack>
  );
}
