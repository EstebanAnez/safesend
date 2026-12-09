'use client';

import NextLink from 'next/link';
import { Button } from '@coinbase/cds-web/buttons';
import { useTheme } from '@coinbase/cds-web/hooks/useTheme';
import { Box, Grid, HStack, VStack } from '@coinbase/cds-web/layout';
import { Spinner } from '@coinbase/cds-web/loaders';
import { Tag } from '@coinbase/cds-web/tag';
import { Text } from '@coinbase/cds-web/typography';
import { useAuditLog } from '@/hooks/useAuditLog';
import { formatTime } from '@/lib/format';
import { summarizeDecisions } from '@/payee/insights';
import type { DecisionSummary } from '@/payee/insights';
import type { PayoutDecision } from '@/payee/payout';
import { DECISION_TAG } from './decisionTag';

const pct = (part: number, whole: number) =>
  whole === 0 ? '0%' : `${Math.round((part / whole) * 100)}%`;

/**
 * Risk dashboard (D38): what the payout check decided, from the audit log.
 * Counts checks, not payments, and never claims money saved: the data is the
 * demo's own.
 */
export function RiskDashboard() {
  const { state, refresh } = useAuditLog();
  const summary = state.status === 'success' ? summarizeDecisions(state.data) : null;

  return (
    <VStack gap={4}>
      <VStack gap={1}>
        <Text as="h1" font="title2">
          Risk dashboard
        </Text>
        <Text as="p" font="body" color="fgMuted">
          What the payout check decided, counted from the audit log. Every check counts, including a
          re-check of the same row after a release or a recovery. This is the demo’s own data, not
          fraud prevented.
        </Text>
      </VStack>
      <Box>
        <Button variant="secondary" onClick={() => void refresh()}>
          Refresh
        </Button>
      </Box>

      {(state.status === 'loading' || state.status === 'idle') && (
        <Spinner size={2} accessibilityLabel="Loading the risk dashboard" />
      )}
      {state.status === 'error' && (
        <Text as="p" font="body" role="alert">
          {state.error.message}
        </Text>
      )}
      {summary &&
        (summary.checks === 0 ? (
          <Text as="p" font="body" color="fgMuted">
            No payout checks yet.{' '}
            <NextLink href="/business/payouts">
              <Text as="span" font="body" color="fgPrimary" underline>
                Check the sample batch on Payouts
              </Text>
            </NextLink>{' '}
            and come back.
          </Text>
        ) : (
          <Dashboard summary={summary} />
        ))}
    </VStack>
  );
}

function Dashboard({ summary }: { summary: DecisionSummary }) {
  const decisions: PayoutDecision[] = ['ALLOW', 'HOLD', 'BLOCK'];
  return (
    <VStack gap={4}>
      <VStack gap={1} as="section" aria-labelledby="totals-heading">
        <Text as="h2" font="title3" id="totals-heading">
          Decisions
        </Text>
        <Grid templateColumns="repeat(auto-fit, minmax(min(100%, 160px), 1fr))" gap={2}>
          <StatTile label="Payout checks" value={summary.checks.toLocaleString('en-US')} />
          {decisions.map((d) => (
            <StatTile
              key={d}
              label={DECISION_TAG[d].text}
              tag={d}
              value={summary.counts[d].toLocaleString('en-US')}
              note={`${pct(summary.counts[d], summary.checks)} of checks`}
            />
          ))}
        </Grid>
        <Text as="p" font="label2" color="fgMuted">
          From {formatTime(summary.firstAt)} to {formatTime(summary.lastAt)}.{' '}
          {summary.sources.dashboard.toLocaleString('en-US')} from this dashboard,{' '}
          {summary.sources.api.toLocaleString('en-US')} from the API.
        </Text>
      </VStack>

      <Grid
        templateColumns="repeat(auto-fit, minmax(min(100%, 380px), 1fr))"
        gap={4}
        alignItems="start"
      >
        <StopReasons summary={summary} />
        <RecentStops summary={summary} />
      </Grid>
    </VStack>
  );
}

function StatTile({
  label,
  value,
  note,
  tag,
}: {
  label: string;
  value: string;
  note?: string;
  tag?: PayoutDecision;
}) {
  return (
    <VStack gap={0.5} padding={2} bordered borderRadius={300}>
      <HStack gap={1} alignItems="center">
        {tag ? (
          <Tag colorScheme={DECISION_TAG[tag].tone} emphasis="high">
            {label}
          </Tag>
        ) : (
          <Text as="p" font="label1">
            {label}
          </Text>
        )}
      </HStack>
      <Text as="p" font="display3">
        {value}
      </Text>
      {note && (
        <Text as="p" font="label2" color="fgMuted">
          {note}
        </Text>
      )}
    </VStack>
  );
}

/** Ranked horizontal bars, one hue: the deciding reason of each HOLD and BLOCK. */
function StopReasons({ summary }: { summary: DecisionSummary }) {
  const theme = useTheme();
  const max = Math.max(1, ...summary.stopReasons.map((r) => r.count));
  const stopped = summary.counts.HOLD + summary.counts.BLOCK;
  return (
    <VStack gap={1.5} as="section" aria-labelledby="reasons-heading">
      <Text as="h2" font="title3" id="reasons-heading">
        Why checks were stopped
      </Text>
      {summary.stopReasons.length === 0 ? (
        <Text as="p" font="body" color="fgMuted">
          Nothing was held or blocked.
        </Text>
      ) : (
        <VStack as="ol" gap={1.5} aria-label="Reasons, most frequent first">
          {summary.stopReasons.map((r) => (
            <VStack as="li" key={`${r.decision}-${r.label}`} gap={0.5}>
              <HStack justifyContent="space-between" gap={1} alignItems="center">
                <HStack gap={1} alignItems="center" flexWrap="wrap">
                  <Tag colorScheme={DECISION_TAG[r.decision].tone}>
                    {DECISION_TAG[r.decision].text}
                  </Tag>
                  <Text as="span" font="body">
                    {r.label}
                  </Text>
                </HStack>
                <Text as="span" font="headline">
                  {r.count}{' '}
                  <Text as="span" font="label2" color="fgMuted">
                    ({pct(r.count, stopped)})
                  </Text>
                </Text>
              </HStack>
              <div
                aria-hidden="true"
                style={{
                  height: 8,
                  width: `${(r.count / max) * 100}%`,
                  minWidth: 4,
                  borderRadius: 4,
                  backgroundColor: `rgb(${theme.spectrum.blue60})`,
                }}
              />
            </VStack>
          ))}
        </VStack>
      )}
      <Text as="p" font="label2" color="fgMuted">
        Percentages are of the {stopped} held or blocked checks.
      </Text>
    </VStack>
  );
}

function RecentStops({ summary }: { summary: DecisionSummary }) {
  return (
    <VStack gap={1.5} as="section" aria-labelledby="recent-heading">
      <Text as="h2" font="title3" id="recent-heading">
        Latest holds and blocks
      </Text>
      {summary.recentStops.length === 0 ? (
        <Text as="p" font="body" color="fgMuted">
          Nothing was held or blocked.
        </Text>
      ) : (
        <VStack
          as="ol"
          bordered
          borderRadius={300}
          overflow="hidden"
          aria-label="Latest holds and blocks, newest first"
        >
          {summary.recentStops.map((s, i) => (
            <Box
              as="li"
              key={s.id}
              padding={1.5}
              borderedBottom={i < summary.recentStops.length - 1}
            >
              <VStack gap={0.5}>
                <HStack gap={1} alignItems="center" flexWrap="wrap">
                  <Tag colorScheme={DECISION_TAG[s.decision].tone} emphasis="high">
                    {DECISION_TAG[s.decision].text}
                  </Tag>
                  <Text as="span" font="headline">
                    {s.name}
                  </Text>
                  <Text as="span" font="body">
                    {s.amountUsdc ? `${Number(s.amountUsdc).toLocaleString('en-US')} USDC` : ''}
                  </Text>
                </HStack>
                <Text as="p" font="label2">
                  {s.reason}
                </Text>
                <Text as="p" font="label2" color="fgMuted">
                  {formatTime(s.at)}
                </Text>
              </VStack>
            </Box>
          ))}
        </VStack>
      )}
      <NextLink href="/business/audit">
        <Text as="span" font="label1" color="fgPrimary" underline>
          See every entry in the audit log
        </Text>
      </NextLink>
    </VStack>
  );
}
