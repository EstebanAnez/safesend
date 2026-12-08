'use client';

import { Button } from '@coinbase/cds-web/buttons';
import { Box, HStack, VStack } from '@coinbase/cds-web/layout';
import { Text } from '@coinbase/cds-web/typography';
import type { Address } from 'viem';
import type { AdminResult, AttestationPlanJson } from '@/hooks/usePayeeAdmin';
import { useBaseAccount } from '@/hooks/useBaseAccount';
import { usePublishAttestation } from '@/hooks/usePublishAttestation';
import type { PublishPhase } from '@/hooks/usePublishAttestation';
import { sameAddress } from '@/risk/address';
import { displayAddress } from '@/risk/names';

export interface PublishPanelProps {
  payeeName: string;
  verifiedAddress: Address;
  payer: Address;
  plan: () => Promise<AdminResult<AttestationPlanJson>>;
  record: (txHash: string) => Promise<AdminResult<unknown>>;
  onDone: () => void;
  onCancel: () => void;
}

const STATUS_TEXT: Partial<Record<PublishPhase['kind'], string>> = {
  preparing: 'Preparing the attestation…',
  waiting: 'Sent. Waiting for Base Sepolia to include it…',
  recording: 'Mined. SafeSend is reading the transaction to confirm the stamp…',
};

/**
 * Publish a verification onchain (D34): one EAS attestation from the payer
 * wallet to the payee's verified wallet. Costs a little testnet ETH; nothing
 * is paid to anyone.
 */
export function PublishPanel(props: PublishPanelProps) {
  const { payeeName, verifiedAddress, payer, plan, record, onDone, onCancel } = props;
  const wallet = useBaseAccount();
  const { phase, publish } = usePublishAttestation({ plan, record });
  const busy = ['preparing', 'confirm-in-wallet', 'waiting', 'recording'].includes(phase.kind);
  const wrongWallet = Boolean(wallet.address && !sameAddress(wallet.address, payer));

  return (
    <VStack
      gap={1.5}
      as="section"
      aria-labelledby="publish-heading"
      bordered
      borderRadius={300}
      padding={2}
    >
      <Text as="h3" font="headline" id="publish-heading">
        Publish {payeeName}’s verification onchain
      </Text>
      <Text as="p" font="body" color="fgMuted">
        This writes a public record (an EAS attestation on Base Sepolia) saying the payer wallet{' '}
        {displayAddress(payer)} verified {displayAddress(verifiedAddress)}. Anyone can check it
        without trusting SafeSend. No names go onchain. It costs a little testnet ETH and pays
        nobody.
      </Text>

      {wallet.address ? (
        <HStack gap={1} alignItems="center" flexWrap="wrap">
          <Text as="p" font="label2">
            Connected:{' '}
            <Text as="span" font="label2" mono>
              {displayAddress(wallet.address)}
            </Text>
          </Text>
          <Button variant="secondary" compact onClick={() => wallet.disconnect()} disabled={busy}>
            Disconnect
          </Button>
        </HStack>
      ) : (
        <Box>
          <Button
            variant="secondary"
            onClick={() => void wallet.connectWallet()}
            loading={wallet.connecting}
          >
            Connect the payer wallet
          </Button>
        </Box>
      )}

      {wrongWallet && (
        <Text as="p" font="label2" color="fgNegative" role="alert">
          This is not the payer wallet. The stamp must come from {displayAddress(payer)}.
        </Text>
      )}

      {phase.kind !== 'done' && (
        <HStack gap={1}>
          <Button
            onClick={() => void publish()}
            disabled={!wallet.address || wrongWallet || busy}
            loading={busy}
          >
            Publish onchain
          </Button>
          <Button variant="secondary" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
        </HStack>
      )}

      <div role="status">
        {phase.kind === 'confirm-in-wallet' && (
          <Text as="p" font="label2">
            Approve it in your wallet.
            {phase.registersSchema
              ? ' This first stamp also registers SafeSend’s attestation format, once.'
              : ''}
          </Text>
        )}
        {STATUS_TEXT[phase.kind] && (
          <Text as="p" font="label2">
            {STATUS_TEXT[phase.kind]}
          </Text>
        )}
        {phase.kind === 'done' && (
          <HStack gap={1} alignItems="center" flexWrap="wrap">
            <Text as="p" font="label1">
              Published. {payeeName}’s verification is now onchain.
            </Text>
            <Button compact variant="secondary" onClick={onDone}>
              Close
            </Button>
          </HStack>
        )}
      </div>
      {phase.kind === 'error' && (
        <Text as="p" font="label2" color="fgNegative" role="alert">
          {phase.message}
        </Text>
      )}
    </VStack>
  );
}
