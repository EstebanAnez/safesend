'use client';

import { memo } from 'react';
import { Button } from '@coinbase/cds-web/buttons';
import { Box, HStack, VStack } from '@coinbase/cds-web/layout';
import { Tag } from '@coinbase/cds-web/tag';
import { Link, Text } from '@coinbase/cds-web/typography';
import { AddressFingerprint } from '@/components/AddressFingerprint/AddressFingerprint';
import { useBasenames } from '@/hooks/useBasenames';
import { formatTime } from '@/lib/format';
import { utcStamp } from '@/payee/payout';
import type { PayeeView } from '@/payee/views';
import { displayAddress } from '@/risk/names';
import { statusLabel } from './statusLabel';
import { StatusBadge } from '@/components/DecisionBadge/DecisionBadge';

interface Props {
  payees: readonly PayeeView[];
  /** Ids to draw attention to (just verified on stage). */
  highlight: ReadonlySet<string>;
  onNewLink: (payee: PayeeView) => void;
  onChange: (payee: PayeeView) => void;
  onLostKey: (payee: PayeeView) => void;
  /** Open the demo outbox of "Was this you?" messages (D35). */
  onShowAlerts: (payee: PayeeView) => void;
  /** Clear a "not me" freeze after calling the payee (D35). */
  onUnfreeze: (payee: PayeeView) => void;
  /** Publish a signature verification onchain (D34). */
  onPublish: (payee: PayeeView) => void;
  /** Revoke the stamp of an address the payee no longer uses (D34). */
  onRevoke: (payee: PayeeView, stale: PayeeView['staleAttestations'][number]) => void;
}

export const PayeeList = memo(function PayeeList({
  payees,
  highlight,
  onNewLink,
  onChange,
  onLostKey,
  onShowAlerts,
  onUnfreeze,
  onPublish,
  onRevoke,
}: Props) {
  // Display only (D39): the name a verified wallet chose for itself, never a reason to trust it.
  const basenames = useBasenames(
    payees.flatMap((p) => (p.verifiedAddress ? [p.verifiedAddress] : [])),
  );
  const now = Math.floor(Date.now() / 1000);
  return (
    <VStack as="ul" bordered borderRadius={300} overflow="hidden" aria-label="Payees">
      {payees.map((p, i) => {
        const label = statusLabel(p);
        const cooling = p.coolingOffUntil !== null && now < p.coolingOffUntil;
        return (
          <Box
            as="li"
            key={p.id}
            padding={1.5}
            borderedBottom={i < payees.length - 1}
            background={highlight.has(p.id) ? 'bgPositiveWash' : 'bg'}
          >
            <HStack justifyContent="space-between" alignItems="center" gap={2} flexWrap="wrap">
              <VStack gap={0.5} minWidth={0}>
                <Text as="p" font="headline">
                  {p.name}
                </Text>
                <HStack gap={1} alignItems="center" flexWrap="wrap">
                  <Tag colorScheme={label.tone}>{label.text}</Tag>
                  {/* An extra tag, never a replacement: how the address was verified still shows (D32). */}
                  {cooling && <StatusBadge tone="HOLD" label="Cooling off" />}
                  {p.verifiedAddress && (
                    <>
                      <AddressFingerprint address={p.verifiedAddress} />
                      <Text as="span" font="label2" mono color="fgMuted">
                        {displayAddress(p.verifiedAddress)}
                      </Text>
                    </>
                  )}
                  {p.verifiedAddress && basenames.has(p.verifiedAddress.toLowerCase()) && (
                    <Text as="span" font="label2" color="fgMuted">
                      {basenames.get(p.verifiedAddress.toLowerCase())} (name chosen by the wallet
                      owner)
                    </Text>
                  )}
                  {p.pendingAddress && (
                    <Text as="span" font="label2" mono color="fgMuted">
                      → {displayAddress(p.pendingAddress)} (waiting for the new wallet)
                    </Text>
                  )}
                  {p.attestation && (
                    <Link href={p.attestation.url} openInNewWindow font="label2">
                      Onchain stamp (EAS)
                    </Link>
                  )}
                  {p.verifiedAt !== null && (
                    <Text as="span" font="label2" color="fgMuted">
                      {formatTime(p.verifiedAt)}
                    </Text>
                  )}
                  {cooling && p.coolingOffUntil !== null && (
                    <Text as="span" font="label2" color="fgMuted">
                      Payable from {utcStamp(p.coolingOffUntil)}
                    </Text>
                  )}
                </HStack>
                {(p.frozen || p.alertsWaiting > 0) && (
                  <HStack gap={1} alignItems="center" flexWrap="wrap">
                    {p.frozen && (
                      <>
                        <StatusBadge tone="BLOCK" label="Payouts frozen: payee said “not me”" />
                        <Button
                          compact
                          minHeight={44}
                          variant="secondary"
                          onClick={() => onUnfreeze(p)}
                          accessibilityLabel={`Unfreeze ${p.name}`}
                        >
                          Unfreeze
                        </Button>
                      </>
                    )}
                    {p.alertsWaiting > 0 && (
                      <Tag colorScheme="gray">
                        “Was this you?” queued in the demo outbox, no answer yet
                      </Tag>
                    )}
                    <Button
                      compact
                      minHeight={44}
                      variant="tertiary"
                      onClick={() => onShowAlerts(p)}
                      accessibilityLabel={`Messages to ${p.name}`}
                    >
                      Messages
                    </Button>
                  </HStack>
                )}
                {p.staleAttestations.map((stale) => (
                  <HStack key={stale.uid} gap={1} alignItems="center" flexWrap="wrap">
                    <StatusBadge tone="HOLD" label="Old stamp still onchain" />
                    <Text as="span" font="label2" mono color="fgMuted">
                      {displayAddress(stale.address)}
                    </Text>
                    <Button
                      compact
                      minHeight={44}
                      variant="secondary"
                      onClick={() => onRevoke(p, stale)}
                      accessibilityLabel={`Revoke ${p.name}'s old onchain stamp for ${displayAddress(stale.address)}`}
                    >
                      Revoke
                    </Button>
                  </HStack>
                ))}
              </VStack>
              {p.status === 'unverified' ? (
                <Button
                  compact
                  minHeight={44}
                  variant="secondary"
                  onClick={() => onNewLink(p)}
                  accessibilityLabel={`New verification link for ${p.name}`}
                >
                  New link
                </Button>
              ) : (
                <HStack gap={1} flexWrap="wrap">
                  {p.status === 'verified' && p.method === 'signature' && !p.attestation && (
                    <Button
                      compact
                      minHeight={44}
                      variant="secondary"
                      onClick={() => onPublish(p)}
                      accessibilityLabel={`Publish onchain for ${p.name}`}
                    >
                      Publish onchain
                    </Button>
                  )}
                  {/* Seeded demo payees have no real key, so nobody could approve a change. */}
                  {p.method !== 'seeded' && (
                    <Button
                      compact
                      minHeight={44}
                      variant="secondary"
                      onClick={() => onChange(p)}
                      accessibilityLabel={`Change address for ${p.name}`}
                    >
                      Change address
                    </Button>
                  )}
                  <Button
                    compact
                    minHeight={44}
                    variant="tertiary"
                    onClick={() => onLostKey(p)}
                    accessibilityLabel={`${p.name} lost their wallet`}
                  >
                    Lost wallet
                  </Button>
                </HStack>
              )}
            </HStack>
          </Box>
        );
      })}
    </VStack>
  );
});
