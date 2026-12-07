'use client';

import dynamic from 'next/dynamic';
import { Spinner } from '@coinbase/cds-web/loaders';

/** Browser-only, like the verify page (see D27). */
const WalletChange = dynamic(() => import('./WalletChange'), {
  ssr: false,
  loading: () => <Spinner size={3} accessibilityLabel="Loading" />,
});

export function ChangeClient({ token }: { token: string }) {
  return <WalletChange token={token} />;
}
