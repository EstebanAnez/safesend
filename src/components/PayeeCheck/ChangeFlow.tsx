'use client';

import { useState } from 'react';
import { Banner } from '@coinbase/cds-web/banner';
import { Button } from '@coinbase/cds-web/buttons';
import { TextInput } from '@coinbase/cds-web/controls';
import { HStack, VStack } from '@coinbase/cds-web/layout';
import { Spinner } from '@coinbase/cds-web/loaders';
import { Text } from '@coinbase/cds-web/typography';
import NextLink from 'next/link';
import { useChangeInvite } from '@/hooks/useChangeInvite';
import { sameAddress } from '@/risk/address';
import { displayAddress } from '@/risk/names';
import { FOCUS_ON_SHOW } from '@/components/a11y/focus';
import { ADDRESS_CHANGE_LINE } from '@/components/DecisionBadge/decisionLabel';

/** The payee approves a new address from the wallet that is verified now (D26). */
export function ChangeFlow({ token }: { token: string }) {
  const { view, step, address, connectWallet, approve, disconnect } = useChangeInvite(token);
  const [newAddress, setNewAddress] = useState('');

  if (view.status === 'loading' || view.status === 'idle') {
    return <Spinner size={3} accessibilityLabel="Loading your link" />;
  }
  if (view.status === 'error') {
    return (
      <VStack gap={2}>
        <Text as="h1" font="title2">
          This link can’t be used
        </Text>
        <Text as="p" font="body" role="alert">
          {view.error.message}
        </Text>
      </VStack>
    );
  }

  const { org, payee, state } = view.data;
  const busy = step.kind === 'connecting' || step.kind === 'signing' || step.kind === 'submitting';
  const notCurrent = Boolean(address && !sameAddress(address, payee.currentAddress));

  if (step.kind === 'approved') {
    const next = `/business/verify/${encodeURIComponent(step.result.completionToken)}`;
    return (
      <VStack gap={2}>
        <Text as="h1" font="title2" {...FOCUS_ON_SHOW}>
          Step 1 done: your current wallet approved the change
        </Text>
        <Text as="p" font="body">
          Payments still go only to your current wallet. Now verify the new one, so both wallets
          have signed: open this link in the new wallet and sign there.
        </Text>
        <NextLink href={next}>
          <Text as="span" font="headline" color="fgPrimary" underline>
            Verify the new wallet
          </Text>
        </NextLink>
        <Text as="p" font="label2" mono color="fgMuted" overflow="break">
          {typeof window !== 'undefined' ? `${window.location.origin}${next}` : next}
        </Text>
      </VStack>
    );
  }

  return (
    <VStack gap={3}>
      <VStack gap={1}>
        <Text as="h1" font="title2">
          Change where {org.name} pays {payee.name}
        </Text>
        <Text as="p" font="body" color="fgMuted">
          {ADDRESS_CHANGE_LINE} Then the new wallet signs too. This is why an email alone can’t
          change where you are paid. Both signatures are free; nothing is sent.
        </Text>
      </VStack>

      {state !== 'open' ? (
        <Text as="p" font="body" role="alert">
          {state === 'used'
            ? 'This link was already used. Ask the payer for a new one.'
            : 'This link has expired. Ask the payer for a new one.'}
        </Text>
      ) : (
        <VStack gap={2}>
          <VStack gap={1} as="section" aria-labelledby="change-step-1">
            <Text as="h2" font="headline" id="change-step-1">
              1. Connect the wallet that is verified now
            </Text>
            <Text as="p" font="label2" color="fgMuted">
              Verified now:{' '}
              <Text as="span" font="label2" mono>
                {displayAddress(payee.currentAddress)}
              </Text>
            </Text>
            {address ? (
              <HStack gap={1} alignItems="center" flexWrap="wrap">
                <Text as="p" font="body" mono>
                  {displayAddress(address)}
                </Text>
                <Button
                  compact
                  minHeight={44}
                  variant="tertiary"
                  onClick={() => disconnect()}
                  disabled={busy}
                >
                  Use a different wallet
                </Button>
              </HStack>
            ) : (
              <Button
                block
                onClick={() => void connectWallet()}
                loading={step.kind === 'connecting'}
              >
                Connect a Coinbase smart wallet (Base Account)
              </Button>
            )}
            {notCurrent && (
              <Text as="p" font="label2" color="fgNegative" role="alert">
                This isn’t the verified wallet. Connect {displayAddress(payee.currentAddress)} to
                approve a change.
              </Text>
            )}
          </VStack>

          <VStack gap={1} as="section" aria-labelledby="change-step-2">
            <Text as="h2" font="headline" id="change-step-2">
              2. Name the new wallet and approve
            </Text>
            <TextInput
              label="New wallet address"
              placeholder="0x…"
              value={newAddress}
              onChange={(e) => setNewAddress(e.target.value)}
              autoComplete="off"
              spellCheck={false}
            />
            <Banner
              variant="warning"
              startIcon="warning"
              startIconAccessibilityLabel="Check"
              styleVariant="contextual"
              title={
                <Text as="p" font="label1">
                  Only approve a wallet you control
                </Text>
              }
            >
              <Text as="p" font="label2">
                If someone asked you to approve this, stop: {org.name} will never ask you to approve
                a wallet that isn’t yours.
              </Text>
            </Banner>
            <Button
              block
              onClick={() => void approve(newAddress)}
              disabled={!address || notCurrent || busy || newAddress.trim().length === 0}
              loading={step.kind === 'signing' || step.kind === 'submitting'}
            >
              Sign to approve the change
            </Button>
          </VStack>
        </VStack>
      )}

      {step.kind === 'error' && (
        <Text as="p" font="label2" color="fgNegative" role="alert">
          {step.message}
        </Text>
      )}
    </VStack>
  );
}
