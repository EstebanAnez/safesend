'use client';

import { ChangeFlow } from '@/components/PayeeCheck/ChangeFlow';
import { WalletProviders } from '@/components/PayeeCheck/WalletProviders';

/** Wallet providers plus the change flow, loaded in the browser only. */
export default function WalletChange({ token }: { token: string }) {
  return (
    <WalletProviders>
      <ChangeFlow token={token} />
    </WalletProviders>
  );
}
