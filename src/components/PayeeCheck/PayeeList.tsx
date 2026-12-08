'use client';

import { memo } from 'react';
import { Button } from '@coinbase/cds-web/buttons';
import { Box, HStack, VStack } from '@coinbase/cds-web/layout';
import { Tag } from '@coinbase/cds-web/tag';
import { Link, Text } from '@coinbase/cds-web/typography';
import { formatTime } from '@/lib/format';
import type { PayeeView } from '@/payee/views';
import { displayAddress } from '@/risk/names';
import { statusLabel } from './statusLabel';

interface Props {
  payees: readonly PayeeView[];
  /** Ids to draw attention to (just verified on stage). */
  highlight: ReadonlySet<string>;
  onNewLink: (payee: PayeeView) => void;
  onChange: (payee: PayeeView) => void;
  onLostKey: (payee: PayeeView) => void;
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
  onPublish,
  onRevoke,
}: Props) {
  return (
    <VStack as="ul" bordered borderRadius={300} overflow="hidden" aria-label="Payees">
      {payees.map((p, i) => {
        const label = statusLabel(p);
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
                  {p.verifiedAddress && (
                    <Text as="span" font="label2" mono color="fgMuted">
                      {displayAddress(p.verifiedAddress)}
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
                </HStack>
                {p.staleAttestations.map((stale) => (
                  <HStack key={stale.uid} gap={1} alignItems="center" flexWrap="wrap">
                    <Tag colorScheme="yellow">Old stamp still onchain</Tag>
                    <Text as="span" font="label2" mono color="fgMuted">
                      {displayAddress(stale.address)}
                    </Text>
                    <Button
                      compact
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
                      variant="secondary"
                      onClick={() => onChange(p)}
                      accessibilityLabel={`Change address for ${p.name}`}
                    >
                      Change address
                    </Button>
                  )}
                  <Button
                    compact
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
