'use client';

import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Button } from '@coinbase/cds-web/buttons';
import { TextInput } from '@coinbase/cds-web/controls';
import { Box, HStack, VStack } from '@coinbase/cds-web/layout';
import { Text } from '@coinbase/cds-web/typography';
import { useReducedMotion } from 'framer-motion';
import { AddressComparison } from '@/components/AddressComparison/AddressComparison';
import { DecisionBadge } from '@/components/DecisionBadge/DecisionBadge';
import { LOOKALIKE_LINE } from '@/components/DecisionBadge/decisionLabel';
import { checkDemoAddress, EXAMPLES } from '@/components/Home/demoCheck';
import { DECISION_KIND, decisionLine } from '@/components/PayeeCheck/decisionTag';
import type { PayoutResult } from '@/payee/payout';

/** Paste an address, get a decision. The pure engine runs in the browser: no wallet, no sign-up. */
export function AddressCheck() {
  const [input, setInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [checked, setChecked] = useState<{ address: string; result: PayoutResult } | null>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const verdictRef = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();

  const check = (address: string) => {
    if (!address.trim()) {
      setChecked(null);
      setError('Paste an address, or try one of the examples.');
      return;
    }
    setError(null);
    setChecked({ address, result: checkDemoAddress(address) });
  };

  const use = (address: string) => {
    setInput(address);
    check(address);
  };

  // On a phone the result can land below the fold: bring it into view.
  useEffect(() => {
    const el = resultRef.current;
    if (!checked || !el) return;
    const { top, bottom } = el.getBoundingClientRect();
    if (top < 0 || bottom > window.innerHeight)
      el.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' });
  }, [checked, reduce]);

  return (
    <VStack
      as="section"
      aria-labelledby="address-check-heading"
      gap={2}
      padding={{ base: 2, tablet: 3, desktop: 3 }}
      background="bgElevation1"
      bordered
      borderRadius={500}
    >
      <VStack gap={0.5}>
        <Text as="h2" font="title2" id="address-check-heading">
          Paste any address
        </Text>
        <Text as="p" font="body" color="fgMuted">
          SafeSend compares it with the demo company’s payees. No wallet, no sign-up.
        </Text>
      </VStack>

      <VStack
        as="form"
        gap={1.5}
        noValidate
        aria-label="Check an address"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          check(input);
        }}
      >
        <TextInput
          label="Wallet address"
          placeholder="0x…"
          value={input}
          onChange={(e) => {
            setInput(e.target.value);
            setChecked(null);
            setError(null);
          }}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          variant={error ? 'negative' : undefined}
          helperText={error ?? undefined}
        />
        <HStack>
          <Button type="submit">Check address</Button>
        </HStack>
      </VStack>

      <VStack gap={1}>
        <Text as="p" font="label1" id="address-check-examples">
          No address handy? Try one:
        </Text>
        <HStack gap={1} flexWrap="wrap" role="group" aria-labelledby="address-check-examples">
          {EXAMPLES.map((e) => (
            <Button
              key={e.label}
              compact
              minHeight={44}
              variant="secondary"
              onClick={() => use(e.address)}
            >
              {e.label}
            </Button>
          ))}
        </HStack>
      </VStack>

      <div ref={resultRef}>
        {/* Always in the page, so screen readers hear the decision when it changes. */}
        <div ref={verdictRef} tabIndex={-1} aria-live="polite" aria-atomic="true">
          {checked && <Verdict {...checked} />}
        </div>
        {checked && (
          <Details
            result={checked.result}
            onUse={(address) => {
              use(address);
              // The button that had focus is gone with the block: land on the new result.
              verdictRef.current?.focus();
            }}
          />
        )}
      </div>
    </VStack>
  );
}

function Verdict({ address, result }: { address: string; result: PayoutResult }) {
  const lead = result.reasons[0];
  const lookalike = lead?.evidence?.kind === 'lookalike';
  return (
    <VStack gap={1} paddingTop={1}>
      <Box>
        <DecisionBadge decision={DECISION_KIND[result.decision]} />
      </Box>
      {result.decision === 'ALLOW' ? (
        <>
          <Text as="p" font="title4">
            {result.payee?.name}
          </Text>
          <Text as="p" font="body">
            {decisionLine(result, address)}
          </Text>
        </>
      ) : lookalike ? (
        <Text as="p" font="title4">
          {LOOKALIKE_LINE}
        </Text>
      ) : (
        lead && (
          <>
            <Text as="p" font="title4">
              {lead.title}
            </Text>
            <Text as="p" font="body">
              {lead.explanation}
            </Text>
          </>
        )
      )}
    </VStack>
  );
}

function Details({ result, onUse }: { result: PayoutResult; onUse: (address: string) => void }) {
  const evidence = result.reasons.find((r) => r.evidence?.kind === 'lookalike')?.evidence;
  if (evidence?.kind !== 'lookalike' || !result.recoverTo) return null;
  const { name, address } = result.recoverTo;
  return (
    <VStack gap={2} paddingTop={2}>
      <AddressComparison
        comparison={evidence.comparison}
        candidateLabel="You entered"
        anchorLabel={name}
      />
      {/* Checks, doesn't send: there is no payment on this page. */}
      <Button block onClick={() => onUse(address)}>
        Use {name}’s verified address instead
      </Button>
    </VStack>
  );
}
