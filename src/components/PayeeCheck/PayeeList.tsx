'use client';

import { memo } from 'react';
import { Button } from '@coinbase/cds-web/buttons';
import { Box, HStack, VStack } from '@coinbase/cds-web/layout';
import { Tag } from '@coinbase/cds-web/tag';
import { Text } from '@coinbase/cds-web/typography';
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
  /** Open the demo outbox of "Was this you?" messages (D35). */
  onShowAlerts: (payee: PayeeView) => void;
  /** Clear a "not me" freeze after calling the payee (D35). */
  onUnfreeze: (payee: PayeeView) => void;
}

export const PayeeList = memo(function PayeeList({
  payees,
  highlight,
  onNewLink,
  onChange,
  onLostKey,
  onShowAlerts,
  onUnfreeze,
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
                  {p.verifiedAt !== null && (
                    <Text as="span" font="label2" color="fgMuted">
                      {formatTime(p.verifiedAt)}
                    </Text>
                  )}
                </HStack>
                {(p.frozen || p.alertsWaiting > 0) && (
                  <HStack gap={1} alignItems="center" flexWrap="wrap">
                    {p.frozen && (
                      <>
                        <Tag colorScheme="red">Payouts frozen: payee said “not me”</Tag>
                        <Button
                          compact
                          variant="secondary"
                          onClick={() => onUnfreeze(p)}
                          accessibilityLabel={`Unfreeze ${p.name}`}
                        >
                          Unfreeze
                        </Button>
                      </>
                    )}
                    {p.alertsWaiting > 0 && (
                      <Tag colorScheme="gray">“Was this you?” sent, no answer yet</Tag>
                    )}
                    <Button
                      compact
                      variant="tertiary"
                      onClick={() => onShowAlerts(p)}
                      accessibilityLabel={`Messages to ${p.name}`}
                    >
                      Messages
                    </Button>
                  </HStack>
                )}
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
                <HStack gap={1}>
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
