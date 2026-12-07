'use client';

import dynamic from 'next/dynamic';
import { Spinner } from '@coinbase/cds-web/loaders';

/**
 * The wallet SDK only runs in the browser. Loading it client-side keeps it out
 * of the server bundle (its Node entry pulls in optional server-only modules)
 * and out of every other route.
 */
const WalletVerify = dynamic(() => import('./WalletVerify'), {
  ssr: false,
  loading: () => <Spinner size={3} accessibilityLabel="Loading" />,
});

export function VerifyClient({ token }: { token: string }) {
  return <WalletVerify token={token} />;
}
