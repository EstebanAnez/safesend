'use client';

import { useId, useState } from 'react';
import { Banner } from '@coinbase/cds-web/banner';
import { Button } from '@coinbase/cds-web/buttons';
import { TextInput } from '@coinbase/cds-web/controls';
import { getAddress, isAddress } from 'viem';
import { Box, HStack, VStack } from '@coinbase/cds-web/layout';
import { Tag } from '@coinbase/cds-web/tag';
import { Link, Text } from '@coinbase/cds-web/typography';
import { formatUsdc } from '@/lib/amount';
import { TWO_PERSON_RELEASE_MIN } from '@/payee/payout';
import type { AmountRelease } from '@/payee/payout';
import type { CheckResultJson, ReasonJson } from '@/payee/views';
import { displayAddress } from '@/risk/names';
import { AddressComparison } from '@/components/AddressComparison/AddressComparison';
import { AddressFingerprint } from '@/components/AddressFingerprint/AddressFingerprint';
import { DecisionBadge } from '@/components/DecisionBadge/DecisionBadge';
import { LOOKALIKE_LINE } from '@/components/DecisionBadge/decisionLabel';
import { DECISION_KIND, decisionLine } from './decisionTag';

export interface BatchRow {
  key: string;
  name: string;
  address: string;
  amount: bigint;
  memo: string;
  result: CheckResultJson | null;
  /** Checked in this browser, not by the server: never payable (D45). */
  checkedHere?: boolean;
  /** The approval(s) given in this session, kept for the second approver (D37). */
  release?: AmountRelease;
}

interface Props {
  row: BatchRow;
  last: boolean;
  /** BLOCK recovery: pay the imitated payee at their verified address instead. */
  onRecover: (row: BatchRow) => void;
  /** Amount HOLD only: release with who and why. Returns an error message or null. */
  onRelease: (row: BatchRow, release: AmountRelease) => Promise<string | null>;
  /** Set once the row was paid onchain: the explorer link ('' if unknown). */
  paidLink?: string;
  /** ALLOW rows only: the verified wallet's Basename, display only (D39). */
  basename?: string;
  /** Cooling-off rows: when the payee's new address becomes payable (unix seconds). */
  payableFrom?: number;
}

/** One payout row: decision first, then reasons on demand (D29). */
export function PayoutRowCard({
  row,
  last,
  onRecover,
  onRelease,
  paidLink,
  basename,
  payableFrom,
}: Props) {
  // A block shows why without a click; the other rows on demand.
  const [toggled, setToggled] = useState<boolean | null>(null);
  const detailsId = useId();
  const r = row.result;
  const open = toggled ?? r?.decision === 'BLOCK';
  const line = r ? decisionLine(r, row.address, payableFrom ?? null) : null;
  const lead = r?.reasons[0];
  const lookalike = r?.reasons.find((x) => x.comparison);
  const amountHold = r?.decision === 'HOLD' && lead?.code === 'AMOUNT_UNUSUAL';
  const firstApproval =
    r?.decision === 'HOLD' && lead?.code === 'AMOUNT_NEEDS_SECOND_APPROVER'
      ? row.release
      : undefined;

  return (
    <Box
      as="li"
      padding={1.5}
      borderedBottom={!last}
      background={r?.decision === 'BLOCK' ? 'bgNegativeWash' : 'bg'}
    >
      <VStack gap={1}>
        <HStack justifyContent="space-between" alignItems="center" gap={2} flexWrap="wrap">
          <VStack gap={0.5} minWidth={0}>
            <HStack gap={1} alignItems="center" flexWrap="wrap">
              {r ? (
                <DecisionBadge decision={DECISION_KIND[r.decision]} />
              ) : (
                <Tag colorScheme="gray">Not checked</Tag>
              )}
              {paidLink !== undefined && <Tag colorScheme="blue">Paid</Tag>}
              <Text as="p" font="headline">
                {row.name}
              </Text>
            </HStack>
            <HStack gap={1} alignItems="center" flexWrap="wrap">
              {isAddress(row.address, { strict: false }) && (
                <AddressFingerprint address={getAddress(row.address)} />
              )}
              <Text as="p" font="label2" mono color="fgMuted">
                {/^0x[0-9a-fA-F]{40}$/.test(row.address)
                  ? displayAddress(row.address as `0x${string}`)
                  : row.address}
                {row.memo ? ` · ${row.memo}` : ''}
              </Text>
            </HStack>
            {basename && (
              <Text as="p" font="label2" color="fgMuted">
                {basename} (name chosen by the wallet owner)
              </Text>
            )}
            {line && (
              <Text as="p" font="label2">
                {line}
              </Text>
            )}
            {/* The specific reason, unless the line above already says it (a signed match). */}
            {lead && !(r?.decision === 'ALLOW' && line) && (
              <Text as="p" font="label2" color={line ? 'fgMuted' : 'fg'}>
                {lead.title}
              </Text>
            )}
            {paidLink && (
              <Text as="p" font="label2">
                <Link href={paidLink} openInNewWindow>
                  View the payment to {row.name} on the explorer
                </Link>
              </Text>
            )}
          </VStack>
          <HStack
            gap={1}
            alignItems="center"
            justifyContent="space-between"
            width={{ base: '100%', tablet: 'auto', desktop: 'auto' }}
          >
            <Text as="p" font="headline" tabularNumbers>
              {formatUsdc(row.amount)} USDC
            </Text>
            {r && (
              <Button
                compact
                minHeight={44}
                variant="secondary"
                onClick={() => setToggled(!open)}
                aria-expanded={open}
                aria-controls={detailsId}
                accessibilityLabel={`${open ? 'Hide' : 'Show'} reasons for ${row.name}, ${formatUsdc(row.amount)} USDC`}
              >
                {open ? 'Hide' : 'Why?'}
              </Button>
            )}
          </HStack>
        </HStack>

        {/* `hidden` on a plain div: a CDS stack's display class would override it. */}
        <div id={detailsId} hidden={!open}>
          {r && (
            <VStack gap={1.5} paddingTop={1}>
              {lookalike?.comparison && (
                <>
                  <Text as="p" font="title4">
                    {LOOKALIKE_LINE}
                  </Text>
                  <AddressComparison
                    comparison={lookalike.comparison}
                    candidateLabel="In this payout"
                    anchorLabel={lookalike.imitatedName ?? 'Verified address'}
                  />
                </>
              )}
              {r.decision === 'BLOCK' && r.recoverTo && (
                <Button
                  block
                  onClick={() => {
                    setToggled(null);
                    onRecover(row);
                  }}
                >
                  Send to {r.recoverTo.name} instead
                </Button>
              )}
              {r.reasons.map((reason) => (
                <ReasonView key={reason.code + reason.title} reason={reason} />
              ))}
              {r.decision === 'BLOCK' && (
                <Text as="p" font="label2" color="fgMuted">
                  A block can’t be released.
                </Text>
              )}
              {amountHold && (
                <ReleaseForm
                  name={row.name}
                  needsTwo={row.amount >= TWO_PERSON_RELEASE_MIN}
                  onRelease={(by, why) => onRelease(row, { by, why })}
                />
              )}
              {firstApproval && (
                <SecondApproverForm
                  name={row.name}
                  first={firstApproval}
                  onApprove={(secondBy) => onRelease(row, { ...firstApproval, secondBy })}
                />
              )}
            </VStack>
          )}
        </div>
      </VStack>
    </Box>
  );
}

function ReasonView({ reason }: { reason: ReasonJson }) {
  const variant =
    reason.severity === 'block'
      ? 'error'
      : reason.severity === 'hold'
        ? 'warning'
        : 'informational';
  return (
    <Banner
      variant={variant}
      startIcon={variant === 'error' ? 'error' : variant === 'warning' ? 'warning' : 'info'}
      startIconAccessibilityLabel={
        variant === 'error' ? 'Do not send' : variant === 'warning' ? 'Needs approval' : 'Note'
      }
      styleVariant="contextual"
      title={
        <Text as="p" font="label1">
          {reason.title}
        </Text>
      }
    >
      <Text as="p" font="label2">
        {reason.explanation}
      </Text>
    </Banner>
  );
}

function ReleaseForm({
  name,
  needsTwo,
  onRelease,
}: {
  name: string;
  needsTwo: boolean;
  onRelease: (by: string, why: string) => Promise<string | null>;
}) {
  const [by, setBy] = useState('');
  const [why, setWhy] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <VStack gap={1} padding={1.5} borderRadius={300} background="bgAlternate">
      <Text as="p" font="label1">
        Approve this amount
      </Text>
      <Text as="p" font="label2" color="fgMuted">
        Only the amount can be released, and it’s logged with your name and reason. The address
        checks still apply.
        {needsTwo
          ? ` This is ${formatUsdc(TWO_PERSON_RELEASE_MIN)} USDC or more, so it needs a second approver after you. Two different names, both logged. This demo doesn’t check who typed them.`
          : ''}
      </Text>
      <TextInput
        label={`Approved by (payment to ${name})`}
        value={by}
        onChange={(e) => setBy(e.target.value)}
        autoComplete="name"
      />
      <TextInput
        label="Why this amount is expected"
        placeholder="Annual prepayment, PO 2291 signed by the CFO"
        value={why}
        onChange={(e) => setWhy(e.target.value)}
        autoComplete="off"
      />
      {error && (
        <Text as="p" font="label2" color="fgNegative" role="alert">
          {error}
        </Text>
      )}
      <Box>
        <Button
          compact
          minHeight={44}
          loading={busy}
          onClick={async () => {
            setBusy(true);
            setError(await onRelease(by, why));
            setBusy(false);
          }}
        >
          Release with this note
        </Button>
      </Box>
    </VStack>
  );
}

/** Two-person release (D37): someone other than the first approver confirms. */
function SecondApproverForm({
  name,
  first,
  onApprove,
}: {
  name: string;
  first: AmountRelease;
  onApprove: (secondBy: string) => Promise<string | null>;
}) {
  const [secondBy, setSecondBy] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <VStack gap={1} padding={1.5} borderRadius={300} background="bgAlternate">
      <Text as="p" font="label1">
        Second approval
      </Text>
      <Text as="p" font="label2" color="fgMuted">
        {first.by} approved this amount: “{first.why}”. A second approver with a different name
        completes the release. Two different names, both logged. This demo doesn’t check who typed
        them.
      </Text>
      <TextInput
        label={`Second approver (payment to ${name})`}
        value={secondBy}
        onChange={(e) => setSecondBy(e.target.value)}
        autoComplete="name"
      />
      {error && (
        <Text as="p" font="label2" color="fgNegative" role="alert">
          {error}
        </Text>
      )}
      <Box>
        <Button
          compact
          minHeight={44}
          loading={busy}
          onClick={async () => {
            if (!secondBy.trim()) return setError('Say who the second approver is.');
            setBusy(true);
            setError(await onApprove(secondBy));
            setBusy(false);
          }}
        >
          Approve as second approver
        </Button>
      </Box>
    </VStack>
  );
}
