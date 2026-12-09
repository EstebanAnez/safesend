'use client';

import { useState } from 'react';
import { Button } from '@coinbase/cds-web/buttons';
import { HStack, VStack } from '@coinbase/cds-web/layout';
import { Text } from '@coinbase/cds-web/typography';
import type { Address } from 'viem';
import type { AdminResult, AttestationPlanJson } from '@/hooks/usePayeeAdmin';
import { usePublishAttestation } from '@/hooks/usePublishAttestation';
import { useWallet } from '@/hooks/useWallet';
import type { PublishPhase } from '@/hooks/usePublishAttestation';
import { sameAddress } from '@/risk/address';
import { displayAddress } from '@/risk/names';
import { WalletPicker } from './WalletPicker';

export interface PublishPanelProps {
  /** publish: stamp the verified wallet. revoke: withdraw the stamp of an address no longer used. */
  mode: 'publish' | 'revoke';
  payeeName: string;
  /** publish: the verified wallet. revoke: the old address whose stamp is withdrawn. */
  verifiedAddress: Address;
  payer: Address;
  plan: () => Promise<AdminResult<AttestationPlanJson>>;
  record: (txHash: string) => Promise<AdminResult<unknown>>;
  onDone: () => void;
  onCancel: () => void;
}

const STATUS_TEXT: Partial<Record<PublishPhase['kind'], string>> = {
  preparing: 'Preparing the transaction…',
  waiting: 'Sent. Waiting for Base Sepolia to include it…',
  recording: 'Mined. SafeSend is reading the transaction to confirm it…',
};

/**
 * Publish a verification onchain (D34): one EAS attestation from the payer
 * wallet to the payee's verified wallet. Costs a little testnet ETH; nothing
 * is paid to anyone.
 */
export function PublishPanel(props: PublishPanelProps) {
  const { mode, payeeName, verifiedAddress, payer, plan, record, onDone, onCancel } = props;
  const revoke = mode === 'revoke';
  const wallet = useWallet();
  const [chainError, setChainError] = useState<string | null>(null);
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
        {revoke
          ? `Revoke ${payeeName}’s old onchain stamp`
          : `Publish ${payeeName}’s verification onchain`}
      </Text>
      <Text as="p" font="body" color="fgMuted">
        {revoke ? (
          <>
            {payeeName} no longer uses {displayAddress(verifiedAddress)}, but its onchain stamp
            still says it’s verified. Revoking it marks the stamp as withdrawn for anyone who
            checks. It costs a little testnet ETH and pays nobody.
          </>
        ) : (
          <>
            This writes a public, permanent record (an EAS attestation on Base Sepolia) saying the
            payer wallet {displayAddress(payer)} verified {displayAddress(verifiedAddress)}. It
            publicly and permanently links the payer wallet to the payee wallet: anyone can see it,
            and revoking it later marks it withdrawn but doesn’t erase it. No names go onchain: the
            payee is referenced by a salted hash only SafeSend can match. It costs a little testnet
            ETH and pays nobody.
          </>
        )}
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
        <WalletPicker
          options={wallet.options}
          onConnect={(uid) => void wallet.connectWallet(uid)}
          connecting={wallet.connecting}
          purpose="as the payer"
        />
      )}

      {chainError && (
        <Text as="p" font="label2" color="fgNegative" role="alert">
          {chainError}
        </Text>
      )}

      {wrongWallet && (
        <Text as="p" font="label2" color="fgNegative" role="alert">
          This is not the payer wallet. The stamp must come from {displayAddress(payer)}.
        </Text>
      )}

      {phase.kind !== 'done' && (
        <HStack gap={1}>
          <Button
            onClick={async () => {
              // The stamp goes on Base Sepolia, so the wallet must be there first (D41).
              const problem = await wallet.ensureChain();
              setChainError(problem);
              if (!problem) void publish();
            }}
            disabled={!wallet.address || wrongWallet || busy}
            loading={busy}
          >
            {revoke ? 'Revoke onchain' : 'Publish onchain'}
          </Button>
          <Button variant="secondary" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
        </HStack>
      )}

      <div role="status">
        {phase.kind === 'confirm-in-wallet' && (
          <Text as="p" font="label2">
            Approve it in your wallet. Some wallets (MetaMask on Base Sepolia) first ask to upgrade
            this account to a smart account.
            {phase.registersSchema
              ? ' This first stamp also registers SafeSend’s attestation format, once, so a wallet that can’t batch asks for two approvals.'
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
              {revoke
                ? `Revoked. The old stamp is withdrawn onchain.`
                : `Published. ${payeeName}’s verification is now onchain.`}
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
