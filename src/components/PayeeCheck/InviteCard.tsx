'use client';

import { useState } from 'react';
import { Button } from '@coinbase/cds-web/buttons';
import { HStack, VStack } from '@coinbase/cds-web/layout';
import { Text } from '@coinbase/cds-web/typography';
import { FOCUS_ON_SHOW } from '@/components/a11y/focus';
import { QrCode } from './QrCode';

interface Props {
  heading: string;
  body: string;
  url: string;
  qrLabel: string;
  /** Shown as a live status line while waiting; null when done. */
  waiting: string | null;
}

/** A one-time link and its QR code for a payee, with their live status. */
export function InviteCard({ heading, body, url, qrLabel, waiting }: Props) {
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
        {heading}
      </Text>
      <HStack gap={2} flexWrap="wrap" alignItems="center">
        <QrCode value={url} label={qrLabel} />
        <VStack gap={1} minWidth={0} flexBasis={240} flexGrow={1}>
          <Text as="p" font="body">
            {body}
          </Text>
          <Text as="p" font="label2" mono color="fgMuted" overflow="break">
            {url}
          </Text>
          <HStack gap={1} alignItems="center">
            <Button
              compact
              minHeight={44}
              variant="secondary"
              onClick={() => {
                void navigator.clipboard?.writeText(url).then(() => setCopied(true));
              }}
            >
              {copied ? 'Copied' : 'Copy link'}
            </Button>
            {waiting && (
              <Text as="p" font="label2" color="fgMuted" role="status">
                {waiting}
              </Text>
            )}
          </HStack>
        </VStack>
      </HStack>
    </VStack>
  );
}
