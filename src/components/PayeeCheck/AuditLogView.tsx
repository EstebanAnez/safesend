'use client';

import { Banner } from '@coinbase/cds-web/banner';
import { Button } from '@coinbase/cds-web/buttons';
import { Box, HStack, VStack } from '@coinbase/cds-web/layout';
import { Tag } from '@coinbase/cds-web/tag';
import { Text } from '@coinbase/cds-web/typography';
import { EmptyState, LoadingState } from '@/components/EmptyState/EmptyState';
import { useAuditLog } from '@/hooks/useAuditLog';
import { formatTime } from '@/lib/format';
import { auditToCsv } from '@/payee/auditCsv';
import type { AuditKind } from '@/payee/types';

const KIND_LABEL: Record<AuditKind, string> = {
  'payee-created': 'Payee added',
  'invite-created': 'Link created',
  'payee-verified': 'Verified',
  'change-approved-by-old-key': 'Change approved (old key)',
  'change-completed': 'Change completed (both keys)',
  'manual-reverification': 'Manual re-verification (weaker)',
  'verification-rejected': 'Refused',
  'payout-decision': 'Payout decision',
  'payout-released': 'Amount hold released',
  'payout-release-approved': 'First approval, waiting for a second',
  'payout-executed': 'Payout sent',
  'change-alert-sent': '"Was this you?" queued (demo outbox)',
  'change-confirmed-by-payee': 'Payee confirmed the change',
  'change-reported-by-payee': 'Payee reported: not me',
  'payee-unfrozen': 'Payouts unfrozen',
  'attestation-published': 'Published onchain (EAS)',
  'attestation-revoked': 'Onchain stamp revoked',
  'demo-reset': 'Demo reset',
};

/** Append-only audit log (D29): who verified what, every decision with its reasons and engine version. */
export function AuditLogView() {
  const { state, refresh } = useAuditLog();

  const exportCsv = () => {
    if (state.status !== 'success') return;
    const blob = new Blob([auditToCsv([...state.data].reverse())], {
      type: 'text/csv;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `safesend-audit-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <VStack gap={3}>
      <VStack gap={1}>
        <Text as="h1" font="title2">
          Audit log
        </Text>
        <Text as="p" font="body" color="fgMuted">
          Append-only: verifications, address changes, every payout decision with its reasons and
          the engine version that made it, and releases with who approved them. Newest first.
        </Text>
      </VStack>
      <HStack gap={1}>
        <Button variant="secondary" onClick={() => void refresh()}>
          Refresh
        </Button>
        <Button
          onClick={exportCsv}
          disabled={state.status !== 'success' || state.data.length === 0}
        >
          Export CSV
        </Button>
      </HStack>
      {(state.status === 'loading' || state.status === 'idle') && (
        <LoadingState picture="nuxChecklist" label="Loading the audit log" />
      )}
      {state.status === 'error' && (
        <div role="alert">
          <Banner
            variant="error"
            startIcon="error"
            startIconAccessibilityLabel="Error"
            styleVariant="contextual"
            title={
              <Text as="p" font="label1">
                The audit log didn’t load
              </Text>
            }
          >
            <Text as="p" font="label2">
              {state.error.message} The log lives on SafeSend’s server, so nothing in it is lost.
            </Text>
          </Banner>
        </div>
      )}
      {state.status === 'success' &&
        (state.data.length === 0 ? (
          <EmptyState picture="nuxChecklist" title="Nothing logged yet">
            Verify a payee or check a payout, and it shows up here.
          </EmptyState>
        ) : (
          <VStack
            as="ol"
            bordered
            borderRadius={300}
            overflow="hidden"
            aria-label="Audit events, newest first"
          >
            {state.data.map((e, i) => (
              <Box as="li" key={e.id} padding={1.5} borderedBottom={i < state.data.length - 1}>
                <VStack gap={0.5}>
                  <HStack gap={1} alignItems="center" flexWrap="wrap">
                    <Tag colorScheme={e.kind === 'verification-rejected' ? 'red' : 'gray'}>
                      {KIND_LABEL[e.kind]}
                    </Tag>
                    <Text as="span" font="label2" color="fgMuted">
                      {formatTime(e.at)}
                    </Text>
                  </HStack>
                  <Text as="p" font="body">
                    {e.summary}
                  </Text>
                  <Text as="p" font="label2" color="fgMuted" mono overflow="break">
                    {e.engineVersion}
                  </Text>
                </VStack>
              </Box>
            ))}
          </VStack>
        ))}
    </VStack>
  );
}
