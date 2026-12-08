'use client';

import { PublishPanel } from './PublishPanel';
import type { PublishPanelProps } from './PublishPanel';
import { WalletProviders } from './WalletProviders';

/** Wallet providers plus the publish panel, loaded in the browser only (like PayWallet). */
export default function PublishWallet(props: PublishPanelProps) {
  return (
    <WalletProviders>
      <PublishPanel {...props} />
    </WalletProviders>
  );
}
