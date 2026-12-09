'use client';

import { Button } from '@coinbase/cds-web/buttons';
import { VStack } from '@coinbase/cds-web/layout';
import { Link, Text } from '@coinbase/cds-web/typography';
import { COINBASE_TESTNET_ISSUE_URL } from '@/lib/walletOptions';
import type { WalletOption } from '@/lib/walletOptions';

interface Props {
  options: readonly WalletOption[];
  onConnect: (uid: string) => void;
  connecting: boolean;
  disabled?: boolean;
  /** Who is connecting, for the button text ("Connect MetaMask" vs "… as the payer"). */
  purpose?: string;
}

/**
 * Wallet choice (D41): browser wallets first, then Coinbase Wallet with an
 * accurate note about its current testnet limitation. Text, never only color.
 */
export function WalletPicker({ options, onConnect, connecting, disabled, purpose }: Props) {
  const hasBrowser = options.some((o) => o.kind === 'browser');
  const hasCoinbase = options.some((o) => o.kind === 'coinbase');
  return (
    <VStack gap={1}>
      {options.map((o) => (
        <Button
          key={o.uid}
          block
          variant={o.kind === 'browser' ? 'primary' : 'secondary'}
          onClick={() => onConnect(o.uid)}
          loading={connecting}
          disabled={disabled}
        >
          {`Connect ${o.label}${purpose ? ` ${purpose}` : ''}`}
        </Button>
      ))}
      {!hasBrowser && (
        <Text as="p" font="label2">
          No browser wallet found here. On a phone, open this page inside MetaMask (its Browser
          tab). On a laptop, use the MetaMask extension.
        </Text>
      )}
      {hasCoinbase && (
        <Text as="p" font="label2" color="fgMuted">
          Coinbase Wallet: accounts created recently are refused on Base Sepolia, the test network
          this demo uses (
          <Link href={COINBASE_TESTNET_ISSUE_URL} openInNewWindow>
            Coinbase issue #363
          </Link>
          ). Older accounts still work.
        </Text>
      )}
    </VStack>
  );
}
