'use client';

import type { ReactNode } from 'react';
import { VStack } from '@coinbase/cds-web/layout';
import { AppFooter } from '@/components/AppFooter/AppFooter';
import { AppHeader } from '@/components/AppHeader/AppHeader';

/** Page chrome shared by every route. Vendor pages turn `nav` off: the payer's links aren't theirs. */
export function DemoShell({
  children,
  maxWidth = 1120,
  nav = true,
}: {
  children: ReactNode;
  maxWidth?: number;
  nav?: boolean;
}) {
  return (
    <VStack background="bg" minHeight="100vh">
      <AppHeader nav={nav} />
      <VStack
        as="main"
        flexGrow={1}
        padding={{ base: 2, tablet: 3, desktop: 3 }}
        maxWidth={maxWidth}
        width="100%"
        alignSelf="center"
      >
        {children}
      </VStack>
      <AppFooter />
    </VStack>
  );
}
