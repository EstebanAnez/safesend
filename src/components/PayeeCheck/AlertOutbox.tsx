'use client';

import { useEffect, useState } from 'react';
import { Button } from '@coinbase/cds-web/buttons';
import { HStack, VStack } from '@coinbase/cds-web/layout';
import { Spinner } from '@coinbase/cds-web/loaders';
import { Tag } from '@coinbase/cds-web/tag';
import { Link, Text } from '@coinbase/cds-web/typography';
import { FOCUS_ON_SHOW } from '@/components/a11y/focus';
import type { AdminResult } from '@/hooks/usePayeeAdmin';
import { formatTime } from '@/lib/format';
import type { ChangeAlert } from '@/payee/types';
import { displayAddress } from '@/risk/names';
import { QrCode } from './QrCode';
import { StatusBadge } from '@/components/DecisionBadge/DecisionBadge';

interface Props {
  payeeName: string;
  origin: string;
  load: () => Promise<AdminResult<{ alerts: ChangeAlert[] }>>;
  onClose: () => void;
}

/**
 * Demo outbox (D35): in production this message goes by email or SMS to the
 * payee's contact on file. The demo sends nothing; it shows the message here
 * so the presenter can open the link, or scan its QR code, on another phone.
 */
export function AlertOutbox({ payeeName, origin, load, onClose }: Props) {
  const [alerts, setAlerts] = useState<ChangeAlert[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void load().then((r) => {
      if (cancelled) return;
      if (r.ok) setAlerts(r.value.alerts);
      else setError(r.message);
    });
    return () => {
      cancelled = true;
    };
  }, [load]);

  return (
    <VStack gap={2} as="section" aria-labelledby="outbox-heading">
      <Text as="h3" font="title3" id="outbox-heading" {...FOCUS_ON_SHOW}>
        “Was this you?” messages to {payeeName}
      </Text>
      <Text as="p" font="body" color="fgMuted">
        Demo outbox: a real deployment would send these by email or SMS to the contact you already
        had for {payeeName}. Nothing was sent. Scan a QR code or open a link to answer as the payee.
      </Text>
      {error && (
        <Text as="p" font="label2" color="fgNegative" role="alert">
          {error}
        </Text>
      )}
      {!alerts && !error && <Spinner size={2} accessibilityLabel="Loading messages" />}
      {alerts?.map((a) => (
        <VStack key={a.token} gap={1} padding={2} bordered borderRadius={300}>
          <HStack gap={1} alignItems="center" flexWrap="wrap">
            {a.response ? (
              <StatusBadge
                tone={a.response.answer === 'me' ? 'ALLOW' : 'BLOCK'}
                label={a.response.answer === 'me' ? 'Confirmed by payee' : 'Reported: not me'}
              />
            ) : (
              <Tag colorScheme="gray">Waiting for an answer</Tag>
            )}
            <Text as="span" font="label2" color="fgMuted">
              {formatTime(a.createdAt)}
            </Text>
          </HStack>
          <Text as="p" font="body">
            {a.kind === 'change-approved' ? 'Your wallet approved' : 'We recorded'} a change of your
            payout wallet to{' '}
            <Text as="span" font="body" mono>
              {displayAddress(a.toAddress)}
            </Text>
            . Was this you?
          </Text>
          {!a.response && (
            <QrCode
              value={`${origin}/business/alert/${a.token}`}
              size={160}
              label={`QR code: the “Was this you?” link for ${payeeName}`}
            />
          )}
          <Link href={`${origin}/business/alert/${a.token}`} openInNewWindow font="label2">
            Open the link as {payeeName}
          </Link>
        </VStack>
      ))}
      <HStack>
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      </HStack>
    </VStack>
  );
}
