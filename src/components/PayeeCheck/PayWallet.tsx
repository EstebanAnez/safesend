'use client';

import { PayPanel } from './PayPanel';
import type { PayPanelProps } from './PayPanel';
import { WalletProviders } from './WalletProviders';

/** Wallet providers plus the pay panel, loaded in the browser only (see PayoutBatch). */
export default function PayWallet(props: PayPanelProps) {
  return (
    <WalletProviders>
      <PayPanel {...props} />
    </WalletProviders>
  );
}
