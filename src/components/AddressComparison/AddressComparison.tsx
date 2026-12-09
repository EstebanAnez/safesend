'use client';

import { memo, useId } from 'react';
import { Box, HStack, VStack } from '@coinbase/cds-web/layout';
import { Text } from '@coinbase/cds-web/typography';
import type { Address } from 'viem';
import { AddressFingerprint } from '@/components/AddressFingerprint/AddressFingerprint';
import { displayPosition } from '@/risk/confirmation';
import type { CharacterComparison } from '@/risk/types';

const GROUP = 4;
const GROUPS_PER_LINE = 5;

interface Props {
  comparison: CharacterComparison;
  candidateLabel: string;
  anchorLabel: string;
  /** Hex indexes the user is asked to confirm; outlined in the candidate row. */
  highlight?: readonly number[] | null;
}

type Position = CharacterComparison['positions'][number];
type Tone = 'candidate' | 'anchor';

/** Large, but 20 characters still fit on one line of a 360 px phone. */
const CHAR_SIZE = {
  font: 'title3',
  fontSize: { base: 'title3', desktop: 'title2' },
  lineHeight: { base: 'title3', desktop: 'title2' },
} as const;
/** Holds the "0x" column's width on the second line. */
const HIDDEN = { visibility: 'hidden' } as const;
const NONE: ReadonlySet<number> = new Set();

/**
 * The hero of SafeSend: why this address is not the person you think.
 *
 * Read in two seconds, top to bottom:
 * 1. A plain sentence ("Same start and end. Different middle.").
 * 2. A 40-cell strip: hollow cells match, solid cells differ. Shape, not only
 *    color, carries the meaning; the ends look the same, the middle doesn't.
 * 3. The two addresses, large, one above the other in groups of 4, each with
 *    its fingerprint. Differing characters are bold and underlined, and tinted
 *    in the suspect address.
 *
 * Screen readers get the sentence and both full addresses; the strip is an
 * aria-hidden duplicate.
 */
export const AddressComparison = memo(function AddressComparison({
  comparison,
  candidateLabel,
  anchorLabel,
  highlight,
}: Props) {
  const descId = useId();
  const total = comparison.positions.length;
  const middle = total - comparison.prefixMatchLength - comparison.suffixMatchLength;
  const differing = total - comparison.totalMatching;
  const highlighted = new Set(highlight ?? []);
  const lines = chunk(chunk(comparison.positions, GROUP), GROUPS_PER_LINE);

  return (
    <VStack
      gap={2}
      padding={{ base: 1.5, tablet: 2, desktop: 2 }}
      borderRadius={400}
      bordered
      background="bg"
      aria-describedby={descId}
      role="group"
      aria-label={`Address comparison: ${candidateLabel} versus ${anchorLabel}`}
    >
      <VStack gap={0.5}>
        <Text as="p" font="title3">
          Same start and end. Different middle.
        </Text>
        <Text as="p" font="body" color="fgMuted" id={descId}>
          The first {comparison.prefixMatchLength} and last {comparison.suffixMatchLength}{' '}
          characters match {anchorLabel}. {differing} of the {middle} characters in between are
          different, so this is a different address.
        </Text>
      </VStack>

      <MatchStrip positions={comparison.positions} />

      <HStack gap={2} flexWrap="wrap" aria-hidden="true">
        <Legend swatch="solid" label="Different" />
        <Legend swatch="hollow" label="Same" />
      </HStack>

      {/* One image to a screen reader, named with both full addresses; spelling out 80
          styled characters one by one helps nobody. */}
      <VStack
        gap={2}
        role="img"
        aria-label={`${candidateLabel}: ${comparison.candidate}. ${anchorLabel}: ${comparison.anchor}.`}
      >
        {lines.map((groups, lineIndex) => (
          <VStack key={lineIndex} gap={1}>
            {/* Every row is labelled, continuation rows included, so the two are never confused. */}
            <AddressLine
              address={comparison.candidate}
              label={rowLabel(candidateLabel, groups)}
              groups={groups}
              pick={(p) => p.candidate}
              tone="candidate"
              highlighted={highlighted}
              prefix={lineIndex === 0}
            />
            <AddressLine
              address={comparison.anchor}
              label={rowLabel(anchorLabel, groups)}
              groups={groups}
              pick={(p) => p.anchor}
              tone="anchor"
              highlighted={NONE}
              prefix={lineIndex === 0}
            />
          </VStack>
        ))}
      </VStack>
    </VStack>
  );
});

function MatchStrip({ positions }: { positions: readonly Position[] }) {
  return (
    <VStack gap={0.5} aria-hidden="true">
      <HStack gap={0.5} width="100%">
        {chunk(positions, GROUP).map((group, g) => (
          <HStack key={g} gap={0.25} flexGrow={1}>
            {group.map((p) => (
              <Box
                key={p.index}
                flexGrow={1}
                height={20}
                borderRadius={100}
                bordered={p.match}
                background={p.match ? 'bg' : 'bgNegative'}
                data-match={p.match}
              />
            ))}
          </HStack>
        ))}
      </HStack>
      <HStack justifyContent="space-between">
        <Text font="label2" color="fgMuted">
          start
        </Text>
        <Text font="label2" color="fgMuted">
          middle
        </Text>
        <Text font="label2" color="fgMuted">
          end
        </Text>
      </HStack>
    </VStack>
  );
}

function AddressLine({
  address,
  label,
  groups,
  pick,
  tone,
  highlighted,
  prefix,
}: {
  address: Address;
  label: string;
  groups: readonly (readonly Position[])[];
  pick: (p: Position) => string;
  tone: Tone;
  highlighted: ReadonlySet<number>;
  prefix: boolean;
}) {
  return (
    <VStack gap={0.25}>
      <HStack gap={1} alignItems="center">
        <AddressFingerprint address={address} />
        <Text font="label2" color="fgMuted">
          {label}
        </Text>
      </HStack>
      {/* Never wraps, so every character sits right above or below its counterpart. */}
      <HStack gap={0.5} alignItems="baseline">
        <Text mono {...CHAR_SIZE} color="fgMuted" style={prefix ? undefined : HIDDEN}>
          0x
        </Text>
        {groups.map((group, g) => (
          <Text key={g} mono {...CHAR_SIZE} color="fgMuted">
            {group.map((p) => (
              <Char
                key={p.index}
                char={pick(p)}
                differs={!p.match}
                tone={tone}
                highlighted={highlighted.has(p.index)}
              />
            ))}
          </Text>
        ))}
      </HStack>
    </VStack>
  );
}

/** A character that differs is bold and underlined in both rows, and tinted in the suspect one. */
function Char({
  char,
  differs,
  tone,
  highlighted,
}: {
  char: string;
  differs: boolean;
  tone: Tone;
  highlighted: boolean;
}) {
  let node = <>{char}</>;
  if (differs) {
    const text = (
      <Text
        as="span"
        font="inherit"
        fontWeight="title1"
        color={tone === 'candidate' ? 'fgNegative' : 'fg'}
        underline
      >
        {char}
      </Text>
    );
    node =
      tone === 'candidate' ? (
        <Box as="span" display="inline" background="bgNegativeWash" borderRadius={100}>
          {text}
        </Box>
      ) : (
        text
      );
  }
  if (!highlighted) return node;
  return (
    <Box
      as="span"
      display="inline"
      bordered
      borderColor="fgPrimary"
      borderWidth={200}
      borderRadius={100}
    >
      {node}
    </Box>
  );
}

function Legend({ swatch, label }: { swatch: 'solid' | 'hollow'; label: string }) {
  return (
    <HStack gap={0.5} alignItems="center">
      <Box
        width={14}
        height={14}
        borderRadius={100}
        bordered={swatch === 'hollow'}
        background={swatch === 'solid' ? 'bgNegative' : 'bg'}
      />
      <Text font="label2" color="fgMuted">
        {label}
      </Text>
    </HStack>
  );
}

/** "You entered (1–20)": 1-based hex positions, not counting "0x". */
function rowLabel(who: string, groups: readonly (readonly Position[])[]): string {
  const flat = groups.flat();
  const first = flat[0];
  const last = flat[flat.length - 1];
  if (!first || !last) return who;
  return `${who} (${first.index + 1}–${last.index + 1})`;
}

function chunk<T>(xs: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < xs.length; i += size) out.push(xs.slice(i, i + size));
  return out;
}

/**
 * The recipient address in groups of 4 with the challenge characters outlined
 * and numbered, for WARNs without a lookalike comparison.
 */
export const AddressWithHighlights = memo(function AddressWithHighlights({
  address,
  highlight,
}: {
  address: Address;
  highlight: readonly number[];
}) {
  const hex = address.slice(2);
  const set = new Set(highlight);
  const groups = chunk(
    Array.from(hex, (char, index) => ({ index, char })),
    GROUP,
  );
  return (
    <Box aria-hidden="true" background="bgAlternate" borderRadius={300} padding={2}>
      <HStack gap={1} flexWrap="wrap" alignItems="baseline">
        <Text mono font="title3" color="fgMuted">
          0x
        </Text>
        {groups.map((group, g) => (
          <Text key={g} mono font="title3">
            {group.map(({ index, char }) =>
              set.has(index) ? (
                <Box
                  key={index}
                  as="span"
                  display="inline"
                  bordered
                  borderColor="fgPrimary"
                  borderWidth={200}
                  borderRadius={100}
                  background="bgPrimaryWash"
                >
                  <Text as="span" mono font="title3" fontWeight="headline">
                    {char}
                  </Text>
                </Box>
              ) : (
                <span key={index}>{char}</span>
              ),
            )}
          </Text>
        ))}
      </HStack>
    </Box>
  );
});

export function describePositions(positions: readonly number[]): string {
  const labels = positions.map(displayPosition);
  if (labels.length <= 1) return labels.join('');
  return `${labels.slice(0, -1).join(', ')} and ${labels[labels.length - 1]}`;
}
