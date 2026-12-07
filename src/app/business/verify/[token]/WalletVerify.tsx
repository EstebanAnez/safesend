'use client';

import { VerifyFlow } from '@/components/PayeeCheck/VerifyFlow';
import { WalletProviders } from '@/components/PayeeCheck/WalletProviders';

/** Wallet providers plus the flow, loaded in the browser only (see VerifyClient). */
export default function WalletVerify({ token }: { token: string }) {
  return (
    <WalletProviders>
      <VerifyFlow token={token} />
    </WalletProviders>
  );
}
