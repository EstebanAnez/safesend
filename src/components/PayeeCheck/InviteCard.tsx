'use client';

import { useState } from 'react';
import { Button } from '@coinbase/cds-web/buttons';
import { HStack, VStack } from '@coinbase/cds-web/layout';
import { Text } from '@coinbase/cds-web/typography';
import { FOCUS_ON_SHOW } from '@/components/a11y/focus';
import { QrCode } from './QrCode';

interface Props {
  payeeName: string;
  url: string;
  /** True once the payee has signed. */
  verified: boolean;
}

/** The link and QR code to hand to a payee, with their live status. */
export function InviteCard({ payeeName, url, verified }: Props) {
  const [copied, setCopied] = useState(false);
  return (
    <VStack
      gap={2}
      bordered
      borderRadius={400}
      padding={2}
      as="section"
      aria-labelledby="invite-heading"
    >
      <Text as="h3" font="title3" id="invite-heading" {...FOCUS_ON_SHOW}>
        {verified ? `${payeeName} is verified` : `Send this link to ${payeeName}`}
      </Text>
      <HStack gap={2} flexWrap="wrap" alignItems="center">
        <QrCode value={url} label={`QR code for ${payeeName}'s verification link`} />
        <VStack gap={1} minWidth={0} flexBasis={240} flexGrow={1}>
          <Text as="p" font="body">
            {verified
              ? `${payeeName} signed from their wallet. Payouts to that exact address can now be allowed.`
              : `${payeeName} opens it on their phone, connects a wallet and signs a free message. No transaction, no fees. The link works once and expires in 7 days.`}
          </Text>
          <Text as="p" font="label2" mono color="fgMuted" overflow="break">
            {url}
          </Text>
          <HStack gap={1} alignItems="center">
            <Button
              compact
              variant="secondary"
              onClick={() => {
                void navigator.clipboard?.writeText(url).then(() => setCopied(true));
              }}
            >
              {copied ? 'Copied' : 'Copy link'}
            </Button>
            {!verified && (
              <Text as="p" font="label2" color="fgMuted" role="status">
                Waiting for {payeeName} to sign…
              </Text>
            )}
          </HStack>
        </VStack>
      </HStack>
    </VStack>
  );
}
