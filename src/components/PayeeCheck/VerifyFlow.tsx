'use client';

import { Banner } from '@coinbase/cds-web/banner';
import { Button } from '@coinbase/cds-web/buttons';
import { Box, HStack, VStack } from '@coinbase/cds-web/layout';
import { Spinner } from '@coinbase/cds-web/loaders';
import { Text } from '@coinbase/cds-web/typography';
import { useVerifyInvite } from '@/hooks/useVerifyInvite';
import { sameAddress } from '@/risk/address';
import { displayAddress } from '@/risk/names';
import { FOCUS_ON_SHOW } from '@/components/a11y/focus';

/** The payee's side: connect a wallet and sign a free message (D26). */
export function VerifyFlow({ token }: { token: string }) {
  const { invite, step, address, connectWallet, signAndSubmit, disconnect } =
    useVerifyInvite(token);

  if (invite.status === 'loading' || invite.status === 'idle') {
    return <Spinner size={3} accessibilityLabel="Loading your link" />;
  }
  if (invite.status === 'error') {
    return (
      <VStack gap={2}>
        <Text as="h1" font="title2">
          This link can’t be used
        </Text>
        <Text as="p" font="body" role="alert">
          {invite.error.message}
        </Text>
      </VStack>
    );
  }

  const { org, payee, state, invite: inv } = invite.data;
  const busy = step.kind === 'connecting' || step.kind === 'signing' || step.kind === 'submitting';
  const wrongWallet = Boolean(
    address && inv.expectedAddress && !sameAddress(address, inv.expectedAddress),
  );

  if (step.kind === 'done') {
    return (
      <VStack gap={2}>
        <Text as="h1" font="title2" {...FOCUS_ON_SHOW}>
          You’re verified
        </Text>
        <Banner
          variant="informational"
          startIcon="checkmark"
          startIconAccessibilityLabel="Done"
          styleVariant="contextual"
          title={
            <Text as="p" font="label1">
              {org.name} can now pay {payee.name} at this wallet
            </Text>
          }
        >
          <Text as="p" font="label2" mono overflow="break">
            {step.payee.verifiedAddress}
          </Text>
        </Banner>
        <Text as="p" font="body" color="fgMuted">
          If you ever change wallets, the change has to be approved from this one. An email can’t do
          it.
        </Text>
      </VStack>
    );
  }

  return (
    <VStack gap={3}>
      <VStack gap={1}>
        <Text as="h1" font="title2">
          {inv.completesChange
            ? `Verify your new wallet for ${org.name}`
            : `${org.name} wants to pay you as ${payee.name}`}
        </Text>
        <Text as="p" font="body" color="fgMuted">
          {inv.completesChange
            ? 'Your current wallet already approved this change. Sign from the new wallet to finish it: until you do, payments keep going to the current one.'
            : 'Prove this is your wallet by signing a free message. It is not a transaction: no fees, and nothing leaves your wallet.'}
        </Text>
      </VStack>

      {state !== 'open' ? (
        <Text as="p" font="body" role="alert">
          {state === 'used'
            ? 'This link was already used. Ask the payer for a new one if you need to verify again.'
            : 'This link has expired. Ask the payer for a new one.'}
        </Text>
      ) : (
        <VStack gap={2}>
          <VStack gap={1} as="section" aria-labelledby="step-connect">
            <Text as="h2" font="headline" id="step-connect">
              1. Connect your wallet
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
            {wrongWallet && inv.expectedAddress && (
              <Text as="p" font="label2" color="fgNegative" role="alert">
                The payer expects the wallet {displayAddress(inv.expectedAddress)}. Connect that
                one.
              </Text>
            )}
          </VStack>

          <VStack gap={1} as="section" aria-labelledby="step-sign">
            <Text as="h2" font="headline" id="step-sign">
              2. Sign to verify
            </Text>
            <Box background="bgAlternate" borderRadius={300} padding={1.5}>
              <Text as="p" font="label2">
                You’ll sign: “I confirm this wallet receives payments from {org.name} as{' '}
                {payee.name}.”
              </Text>
            </Box>
            <Button
              block
              onClick={() => void signAndSubmit()}
              disabled={!address || wrongWallet || busy}
              loading={step.kind === 'signing' || step.kind === 'submitting'}
            >
              Sign and verify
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
