import type { ReactNode } from 'react';
import { VStack } from '@coinbase/cds-web/layout';
import { DemoShell } from '@/components/DemoShell/DemoShell';
import { BusinessNav } from './BusinessNav';

/** Chrome for the payer's pages. Vendor pages (verify, change) don't get the payer's navigation. */
export function PayerShell({ children }: { children: ReactNode }) {
  return (
    <DemoShell>
      <VStack gap={3}>
        <BusinessNav />
        {children}
      </VStack>
    </DemoShell>
  );
}
