'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';
import { formatUnits } from 'viem';
import type { Address } from 'viem';
import { Banner } from '@coinbase/cds-web/banner';
import { Button } from '@coinbase/cds-web/buttons';
import { TextInput } from '@coinbase/cds-web/controls';
import { Box, HStack, VStack } from '@coinbase/cds-web/layout';
import { Tag } from '@coinbase/cds-web/tag';
import { Link, Text } from '@coinbase/cds-web/typography';
import { AddressComparison } from '@/components/AddressComparison/AddressComparison';
import { EXPLORER_BASE_URL } from '@/config/chain';
import { useWalletScan } from '@/hooks/useWalletScan';
import { formatTime } from '@/lib/format';
import { parseAddress } from '@/risk/address';
import { displayAddress } from '@/risk/names';
import { groupScanEntries, techniqueText } from '@/risk/scan';
import type { ScanEntryGroup, ScanEntryJson, WalletScanJson } from '@/risk/scan';

/**
 * Wallet scan (D33): paste any Base Sepolia wallet, see what the engine finds
 * in its real history. Read-only; nothing is signed or sent.
 */
export function WalletScanView() {
  const { state, scan } = useWalletScan();
  const [input, setInput] = useState('');
  const [inputError, setInputError] = useState<string | null>(null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const parsed = parseAddress(input);
    if (!parsed.ok) {
      setInputError('That is not a valid address. Paste the full 0x… address (42 characters).');
      return;
    }
    setInputError(null);
    void scan(parsed.address);
  };

  return (
    <VStack gap={3}>
      <VStack gap={1}>
        <Text as="h1" font="title2">
          Scan a wallet for address poisoning
        </Text>
        <Text as="p" font="body" color="fgMuted">
          Paste any Base Sepolia wallet. SafeSend reads its latest token transfers from the
          blockchain, works out who the wallet really paid (from who signed each transaction), and
          looks for planted look-alikes of those addresses: tiny “dust” payments, 0 USDC transfers
          and fake tokens. Read-only: nothing is signed or sent.
        </Text>
      </VStack>

      <VStack as="form" gap={1.5} onSubmit={submit} noValidate aria-label="Scan a wallet">
        <TextInput
          label="Wallet address (Base Sepolia)"
          placeholder="0x…"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          autoComplete="off"
          spellCheck={false}
          variant={inputError ? 'negative' : undefined}
          helperText={inputError ?? undefined}
        />
        <HStack>
          <Button type="submit" loading={state.status === 'loading'}>
            Scan
          </Button>
        </HStack>
      </VStack>

      <div aria-live="polite">
        {state.status === 'loading' && (
          <Text as="p" font="body" color="fgMuted">
            Reading transfers from the block explorer and checking who signed each one…
          </Text>
        )}
        {state.status === 'error' && (
          <Banner
            variant="error"
            startIcon="error"
            startIconAccessibilityLabel="Error"
            styleVariant="contextual"
            title={
              <Text as="p" font="label1">
                The scan didn’t finish
              </Text>
            }
          >
            <Text as="p" font="label2">
              {state.error.message}
            </Text>
          </Banner>
        )}
        {state.status === 'success' && <Summary data={state.data} />}
      </div>

      {state.status === 'success' && <Results data={state.data} />}
    </VStack>
  );
}

function Summary({ data }: { data: WalletScanJson }) {
  const { counts } = data;
  const found = counts.suspectedPoisoning > 0;
  const planted = counts.suspiciousOrigin;
  const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);
  return (
    <VStack gap={1}>
      <Text as="h2" font="title3">
        {found
          ? `${counts.suspectedPoisoning} suspected poisoning ${plural(counts.suspectedPoisoning, 'entry', 'entries')}`
          : counts.transfers === 0
            ? 'No token transfers found'
            : planted > 0
              ? `${planted} planted-looking ${plural(planted, 'transfer', 'transfers')}, none copying an address this wallet deals with`
              : 'No suspected poisoning in what SafeSend read'}
      </Text>
      <Text as="p" font="body" color="fgMuted">
        Read {counts.transfers} token {plural(counts.transfers, 'transfer', 'transfers')} for{' '}
        <Text as="span" font="body" mono>
          {displayAddress(data.wallet)}
        </Text>
        .{' '}
        {planted > 0 &&
          (found
            ? `${planted} more planted-looking ${plural(planted, 'entry imitates', 'entries imitate')} nobody this wallet verifiably dealt with. `
            : `${plural(planted, 'It arrived', 'They arrived')} the way poisoning does (tiny “dust”, 0 USDC or fake tokens), but ${plural(planted, 'it doesn’t', 'none of them')} imitate an address this wallet verifiably paid or was paid by. Never copy an address from ${plural(planted, 'it', 'them')}. `)}
        {counts.signerUnknown > 0 &&
          `${counts.signerUnknown} ${plural(counts.signerUnknown, 'has', 'have')} no known signer (for example gasless transfers sent by a relayer), so they can’t count as payments this wallet made.`}
      </Text>
      <Text as="p" font="label2" color="fgMuted">
        {data.coverage.kind === 'partial'
          ? data.coverage.note
          : 'Everything the block explorer lists for this wallet was read.'}{' '}
        A clean scan isn’t a guarantee: SafeSend only sees what this history shows.
      </Text>
    </VStack>
  );
}

function Results({ data }: { data: WalletScanJson }) {
  const suspected = data.entries.filter((e) => e.finding.kind === 'suspected-poisoning');
  const groups = groupScanEntries(data.entries);
  return (
    <VStack gap={4}>
      {suspected.length > 0 && (
        <VStack gap={2} as="section" aria-labelledby="scan-suspected">
          <Text as="h2" font="title3" id="scan-suspected">
            Suspected poisoning
          </Text>
          {suspected.map((e) => (
            <SuspectedCard key={e.id} entry={e} />
          ))}
        </VStack>
      )}

      <CounterpartyList
        id="scan-paid"
        title="Addresses this wallet verifiably paid"
        empty="None in what was read. Only real USDC sends signed by this wallet count."
        addresses={data.paid}
      />
      <CounterpartyList
        id="scan-paid-by"
        title="Addresses that paid this wallet"
        empty="None above dust in what was read."
        addresses={data.paidBy}
      />

      <VStack gap={1.5} as="section" aria-labelledby="scan-all">
        <Text as="h2" font="title3" id="scan-all">
          Every transfer read
        </Text>
        {groups.length < data.entries.length && (
          <Text as="p" font="label2" color="fgMuted">
            Identical repeats are shown once with a count. Open a row to see each transfer.
          </Text>
        )}
        <VStack as="ul" bordered borderRadius={300} overflow="hidden" aria-labelledby="scan-all">
          {groups.map((g, i) => (
            <EntryRow key={g.key} group={g} last={i === groups.length - 1} />
          ))}
        </VStack>
      </VStack>
    </VStack>
  );
}

function SuspectedCard({ entry }: { entry: ScanEntryJson }) {
  if (entry.finding.kind !== 'suspected-poisoning') return null;
  const f = entry.finding;
  const anchorLabel =
    f.imitatesBecause === 'you-paid-it'
      ? `an address this wallet paid (${displayAddress(f.imitates)})`
      : `an address that paid this wallet (${displayAddress(f.imitates)})`;
  return (
    <VStack gap={1.5} padding={2} bordered borderRadius={400}>
      <HStack gap={1} alignItems="center" flexWrap="wrap">
        <Tag colorScheme="red">Suspected poisoning</Tag>
        <Text as="span" font="label2" color="fgMuted">
          {formatTime(entry.blockTime)}
        </Text>
      </HStack>
      <Text as="p" font="body">
        <Text as="span" font="body" mono>
          {displayAddress(entry.counterparty)}
        </Text>{' '}
        arrived through {techniqueText(f.technique)}, and it looks like {anchorLabel}. Copying it
        from history would send money to someone else.
      </Text>
      <AddressComparison
        comparison={f.comparison}
        candidateLabel="Planted address"
        anchorLabel={anchorLabel}
      />
      <ExplorerLink txHash={entry.txHash} />
    </VStack>
  );
}

function CounterpartyList({
  id,
  title,
  empty,
  addresses,
}: {
  id: string;
  title: string;
  empty: string;
  addresses: readonly Address[];
}) {
  return (
    <VStack gap={1} as="section" aria-labelledby={id}>
      <Text as="h2" font="headline" id={id}>
        {title} ({addresses.length})
      </Text>
      {addresses.length === 0 ? (
        <Text as="p" font="body" color="fgMuted">
          {empty}
        </Text>
      ) : (
        <VStack as="ul" gap={0.5}>
          {addresses.map((a) => (
            <Text as="li" key={a} font="label2" mono>
              {a}
            </Text>
          ))}
        </VStack>
      )}
    </VStack>
  );
}

const FINDING_TAG = {
  'suspected-poisoning': { text: 'Suspected poisoning', tone: 'red' },
  'suspicious-origin': { text: 'Planted-looking', tone: 'yellow' },
  normal: { text: 'Normal', tone: 'gray' },
} as const;

function EntryRow({ group, last }: { group: ScanEntryGroup; last: boolean }) {
  const [open, setOpen] = useState(false);
  const entries = group.entries;
  const entry = entries[0];
  if (!entry) return null;
  const oldest = entries[entries.length - 1] ?? entry;
  const repeated = entries.length > 1;
  const tag = FINDING_TAG[entry.finding.kind];
  const amount = formatUnits(BigInt(entry.amount), entry.tokenDecimals ?? 0);
  const symbol = entry.isCanonicalUsdc ? 'USDC' : `${entry.tokenSymbol ?? '?'} (not real USDC)`;
  const signer = {
    wallet: 'signed by this wallet',
    'someone-else': 'signed by someone else',
    unknown: 'signer unknown',
  }[entry.signer];
  const verb = entry.direction === 'out' ? 'Sent' : entry.direction === 'in' ? 'Received' : 'Moved';
  return (
    <Box as="li" padding={1.5} borderedBottom={!last}>
      <VStack gap={0.5}>
        <HStack gap={1} alignItems="center" flexWrap="wrap">
          <Tag colorScheme={tag.tone}>{tag.text}</Tag>
          <Text as="span" font="label1">
            {verb} {amount} {symbol}
            {repeated && ` × ${entries.length}`}
          </Text>
        </HStack>
        <Text as="p" font="label2" color="fgMuted">
          {entry.direction === 'out' ? 'To' : 'From'}{' '}
          <Text as="span" font="label2" mono>
            {displayAddress(entry.counterparty)}
          </Text>{' '}
          · {signer} ·{' '}
          {repeated ? (
            `${formatTime(oldest.blockTime)} to ${formatTime(entry.blockTime)}`
          ) : (
            <>
              {formatTime(entry.blockTime)} · <ExplorerLink txHash={entry.txHash} />
            </>
          )}
        </Text>
        {repeated && (
          <VStack gap={0.5} alignItems="flex-start">
            <Button
              compact
              variant="secondary"
              aria-expanded={open}
              onClick={() => setOpen((o) => !o)}
            >
              {open ? 'Hide each transfer' : `Show each transfer (${entries.length})`}
            </Button>
            {open && (
              <VStack as="ul" gap={0.5}>
                {entries.map((e) => (
                  <Text as="li" key={e.id} font="label2" color="fgMuted">
                    {formatTime(e.blockTime)} · <ExplorerLink txHash={e.txHash} />
                  </Text>
                ))}
              </VStack>
            )}
          </VStack>
        )}
      </VStack>
    </Box>
  );
}

function ExplorerLink({ txHash }: { txHash: string }) {
  return (
    <Link href={`${EXPLORER_BASE_URL}/tx/${txHash}`} openInNewWindow font="label2">
      View on explorer
    </Link>
  );
}
