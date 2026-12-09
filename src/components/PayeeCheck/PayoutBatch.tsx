'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import type { ChangeEvent, FormEvent } from 'react';
import { AccessibilityAnnouncer } from '@coinbase/cds-web/AccessibilityAnnouncer';
import { Banner } from '@coinbase/cds-web/banner';
import { Button } from '@coinbase/cds-web/buttons';
import { TextInput } from '@coinbase/cds-web/controls';
import { Box, Grid, HStack, VStack } from '@coinbase/cds-web/layout';
import { Spinner } from '@coinbase/cds-web/loaders';
import { Text } from '@coinbase/cds-web/typography';
import { useReducedMotion } from 'framer-motion';
import { formatUnits } from 'viem';
import { useBasenames } from '@/hooks/useBasenames';
import { usePayeeAdmin } from '@/hooks/usePayeeAdmin';
import { usePayeeOrg } from '@/hooks/usePayeeOrg';
import { useSampleBatch } from '@/hooks/useSampleBatch';
import type { BatchRowRequest } from '@/hooks/usePayeeAdmin';
import { AMOUNT_ERROR_TEXT, formatUsdc, parseUsdcAmount } from '@/lib/amount';
import { parsePayoutCsv } from '@/payee/csv';
import type { CsvProblem } from '@/payee/csv';
import type { AmountRelease, PayoutDecision } from '@/payee/payout';
import { EmptyState } from '@/components/EmptyState/EmptyState';
import { SlowNotice } from '@/components/EmptyState/SlowNotice';
import { DecisionBadge } from '@/components/DecisionBadge/DecisionBadge';
import { DECISION_KIND, decisionLabel } from './decisionTag';
import { PayoutRowCard } from './PayoutRowCard';
import type { BatchRow } from './PayoutRowCard';
import { PresenterBar } from './PresenterBar';
import { WalletUnavailable } from './WalletUnavailable';
import { checkSampleRowsLocally } from './localCheck';

/**
 * The wallet SDK only runs in the browser and only when there is something to
 * pay: it stays out of the server bundle and out of this page's first load.
 */
const PayWallet = dynamic(
  () => import('./PayWallet').catch(() => ({ default: WalletUnavailable })),
  {
    ssr: false,
    loading: () => (
      <VStack gap={1}>
        <Spinner size={3} accessibilityLabel="Loading the wallet" />
        <SlowNotice />
      </VStack>
    ),
  },
);

/** Long enough for a working server; after it, a sample batch is checked here instead. */
const SAMPLE_CHECK_TIMEOUT_MS = 6_000;
const SAMPLE = 'sample-';

const toRequest = (r: BatchRow, release?: AmountRelease): BatchRowRequest => ({
  key: r.key,
  name: r.name,
  address: r.address,
  amount: formatUnits(r.amount, 6),
  memo: r.memo,
  ...(release ? { amountRelease: release } : {}),
});

/** Payout check (D29): upload or type rows, get ALLOW / HOLD / BLOCK with reasons. */
export function PayoutBatch() {
  const admin = usePayeeAdmin();
  const fileId = useId();
  const [rows, setRows] = useState<BatchRow[]>([]);
  const [problems, setProblems] = useState<CsvProblem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [loadingSample, setLoadingSample] = useState(false);
  const [sampleScale, setSampleScale] = useState(1);
  /** Why rows were last checked in this browser instead of by the server (D45). */
  const [localReason, setLocalReason] = useState<'no-passcode' | 'no-answer'>('no-answer');
  const [announcement, setAnnouncement] = useState<string | null>(null);
  const [nextKey, setNextKey] = useState(1);
  /** Rows paid onchain in this session, with their explorer link (D31). */
  const [paid, setPaid] = useState<ReadonlyMap<string, string>>(new Map());
  const org = usePayeeOrg({ watch: false });
  const sampleBatch = useSampleBatch();
  const batchRef = useRef<HTMLDivElement>(null);
  const [loads, setLoads] = useState(0);
  const reduce = useReducedMotion();

  // On a phone the batch is below the form: after loading the sample, bring it into view.
  useEffect(() => {
    const el = batchRef.current;
    if (loads === 0 || !el) return;
    if (el.getBoundingClientRect().top > window.innerHeight * 0.6)
      el.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' });
    // Only when a batch is loaded.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loads]);

  const payer = org.state.status === 'success' ? org.state.data.org.payerAddress : null;
  // When each payee's new address becomes payable, for the cooling-off line (D32).
  const payableFrom = new Map(
    org.state.status === 'success'
      ? org.state.data.payees.flatMap((p) =>
          p.coolingOffUntil === null ? [] : [[p.id, p.coolingOffUntil] as const],
        )
      : [],
  );

  const loadCsv = useCallback(
    (text: string, keyPrefix = 'csv-') => {
      const parsed = parsePayoutCsv(text);
      setProblems(parsed.problems);
      setRows(
        parsed.rows.map((r, i) => ({ ...r, key: `${keyPrefix}${nextKey + i}`, result: null })),
      );
      setNextKey((k) => k + parsed.rows.length);
      setError(null);
      setAnnouncement(
        `${parsed.rows.length} row${parsed.rows.length === 1 ? '' : 's'} loaded${parsed.problems.length ? `, ${parsed.problems.length} with problems` : ''}.`,
      );
    },
    [nextKey],
  );

  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 200_000)
      return setError('That file is too large for a demo batch (200 KB at most).');
    loadCsv(await file.text());
    e.target.value = '';
  };

  const applyResults = useCallback(
    (results: { key: string; result: BatchRow['result'] }[], checkedHere = false) => {
      const byKey = new Map(results.map((r) => [r.key, r.result]));
      setRows((prev) =>
        prev.map((r) =>
          byKey.has(r.key) ? { ...r, result: byKey.get(r.key) ?? null, checkedHere } : r,
        ),
      );
    },
    [],
  );

  /**
   * The server decides, except for sample rows it can't be asked about: nobody typed a
   * passcode, or it didn't answer (D45). A refusal is an answer, so it's never worked around.
   */
  const decide = async (batch: readonly BatchRow[], release?: AmountRelease) => {
    const sample = release ? [] : batch.filter((r) => r.key.startsWith(SAMPLE));
    const noPasscode = admin.passcode.trim() === '' && sample.length === batch.length;
    const r = noPasscode
      ? null
      : await admin.checkBatch(
          batch.map((row) => toRequest(row, release)),
          ...(sample.length > 0 ? [SAMPLE_CHECK_TIMEOUT_MS] : []),
        );
    if (r?.ok) {
      applyResults(r.value.results);
      return { results: r.value.results, problem: null };
    }
    if (sample.length === 0 || r?.failure === 'refused')
      return { results: [], problem: r?.message ?? 'Nothing to check.' };
    const results = checkSampleRowsLocally(sample, sampleScale, Math.floor(Date.now() / 1000));
    setLocalReason(noPasscode ? 'no-passcode' : 'no-answer');
    applyResults(results, true);
    return {
      results,
      problem:
        sample.length < batch.length
          ? `${r?.message ?? ''} Only the sample rows were checked; the others weren’t.`
          : null,
    };
  };

  const checkAll = async () => {
    if (rows.length === 0) return;
    setChecking(true);
    const { results, problem } = await decide(rows);
    setChecking(false);
    setError(problem);
    if (results.length === 0) return;
    const count = (d: PayoutDecision) => results.filter((x) => x.result.decision === d).length;
    setAnnouncement(
      `Checked ${results.length} rows: ${count('ALLOW')} ${decisionLabel('ALLOW')}, ${count('HOLD')} ${decisionLabel('HOLD')}, ${count('BLOCK')} ${decisionLabel('BLOCK')}.`,
    );
  };

  const recheckOne = async (row: BatchRow, release?: AmountRelease) => {
    const { results, problem } = await decide([row], release);
    if (problem) return problem;
    // Keep the first approval on the row, so a second approver can add theirs (D37).
    if (release) {
      setRows((prev) => prev.map((x) => (x.key === row.key ? { ...x, release } : x)));
    }
    const d = results[0]?.result.decision;
    setAnnouncement(`${row.name}: ${d ? decisionLabel(d) : 'checked'}.`);
    return null;
  };

  const recover = async (row: BatchRow) => {
    const to = row.result?.recoverTo;
    if (!to) return;
    // A new destination starts with no approvals.
    const fixed: BatchRow = {
      key: row.key,
      name: to.name,
      address: to.address,
      amount: row.amount,
      memo: row.memo,
      result: null,
    };
    setRows((prev) => prev.map((r) => (r.key === row.key ? fixed : r)));
    const problem = await recheckOne(fixed);
    if (problem) setError(problem);
  };

  const checked = rows.filter((r) => r.result);
  const total = (d: PayoutDecision) => checked.filter((r) => r.result?.decision === d);
  const allowed = total('ALLOW');
  // Display only (D39): names for rows already at a verified address.
  const basenames = useBasenames(
    allowed.flatMap((r) => (r.result?.verifiedAddress ? [r.result.verifiedAddress] : [])),
  );
  const payable = allowed.filter((r) => !paid.has(r.key) && !r.checkedHere);
  const checkedHere = checked.some((r) => r.checkedHere);

  return (
    <VStack gap={4}>
      <AccessibilityAnnouncer message={announcement} />
      <VStack gap={1}>
        <Text as="h1" font="title2">
          Payout check
        </Text>
        <Text as="p" font="body" color="fgMuted">
          Every row is marked before anything is sent. Verified payee means a verified payee at the
          exact address they verified. Needs approval means a person has to resolve it first. Do not
          send can’t be overridden.
        </Text>
      </VStack>

      <Grid
        templateColumns="repeat(auto-fit, minmax(min(100%, 360px), 1fr))"
        gap={4}
        alignItems="start"
      >
        <VStack gap={2} as="section" aria-labelledby="add-rows-heading">
          <Text as="h2" font="title3" id="add-rows-heading">
            Add rows
          </Text>
          <VStack gap={1}>
            <label htmlFor={fileId}>
              <Text as="span" font="label1">
                Upload a CSV (name, address, amount, memo)
              </Text>
            </label>
            <input
              id={fileId}
              type="file"
              accept=".csv,text/csv"
              onChange={onFile}
              // The browser's own text is black, unreadable in dark mode.
              style={{ color: 'var(--color-fg)', minHeight: 44 }}
            />
          </VStack>
          <Box>
            <Button
              variant="secondary"
              loading={loadingSample}
              onClick={async () => {
                setLoadingSample(true);
                const { csv, scale } = await sampleBatch();
                setLoadingSample(false);
                setSampleScale(scale);
                loadCsv(csv, SAMPLE);
                setLoads((n) => n + 1);
              }}
            >
              Load the sample batch
            </Button>
          </Box>
          <ManualRow
            onAdd={(row) => {
              setRows((prev) => [...prev, { ...row, key: `manual-${nextKey}`, result: null }]);
              setNextKey((k) => k + 1);
            }}
          />
          {problems.length > 0 && (
            <VStack gap={0.5} role="alert">
              <Text as="p" font="label1" color="fgNegative">
                {problems.length} row{problems.length === 1 ? '' : 's'} could not be read
              </Text>
              {problems.map((p) => (
                <Text as="p" font="label2" key={`${p.line}-${p.message}`}>
                  Line {p.line}: {p.message}
                </Text>
              ))}
            </VStack>
          )}
        </VStack>

        <VStack gap={2} as="section" aria-labelledby="batch-heading" ref={batchRef}>
          <HStack justifyContent="space-between" alignItems="center" gap={2} flexWrap="wrap">
            <Text as="h2" font="title3" id="batch-heading">
              Batch {rows.length > 0 ? `(${rows.length} rows)` : ''}
            </Text>
            <Button onClick={() => void checkAll()} disabled={rows.length === 0} loading={checking}>
              Check {rows.length || ''} rows
            </Button>
          </HStack>
          {error && (
            <Text as="p" font="label2" color="fgNegative" role="alert">
              {error}
            </Text>
          )}
          {checking && <SlowNotice />}
          {checkedHere && (
            <Banner
              variant="informational"
              startIcon="info"
              startIconAccessibilityLabel="Note"
              styleVariant="contextual"
              title={
                <Text as="p" font="label1">
                  {localReason === 'no-passcode'
                    ? 'Checked in your browser'
                    : 'SafeSend’s server didn’t answer, so this was checked in your browser'}
                </Text>
              }
            >
              <Text as="p" font="label2">
                Same rules, against the demo’s starting payees. These checks aren’t in the audit log
                and can’t be paid.
              </Text>
            </Banner>
          )}
          {checked.length > 0 && (
            <HStack gap={1} alignItems="center" flexWrap="wrap" role="status">
              {(['ALLOW', 'HOLD', 'BLOCK'] as const).map((d) => (
                <DecisionBadge key={d} decision={DECISION_KIND[d]} count={total(d).length} />
              ))}
              <Text as="span" font="label2" color="fgMuted">
                Allowed total: {formatUsdc(allowed.reduce((s, r) => s + r.amount, 0n))} USDC
              </Text>
            </HStack>
          )}
          {rows.length === 0 ? (
            <EmptyState picture="commerceInvoices" title="No payouts yet">
              Upload a CSV, load the sample batch, or add a row.
            </EmptyState>
          ) : (
            <VStack as="ul" bordered borderRadius={300} overflow="hidden" aria-label="Payout rows">
              {rows.map((row, i) => (
                <PayoutRowCard
                  key={row.key}
                  row={row}
                  last={i === rows.length - 1}
                  onRecover={(r) => void recover(r)}
                  {...(row.result?.decision === 'ALLOW' && basenames.has(row.address.toLowerCase())
                    ? { basename: basenames.get(row.address.toLowerCase()) ?? '' }
                    : {})}
                  onRelease={(r, release) => recheckOne(r, release)}
                  {...(row.result?.payee && payableFrom.has(row.result.payee.id)
                    ? { payableFrom: payableFrom.get(row.result.payee.id) ?? 0 }
                    : {})}
                  {...(paid.has(row.key) ? { paidLink: paid.get(row.key) ?? '' } : {})}
                />
              ))}
            </VStack>
          )}
          {paid.size > 0 && (
            <Text as="p" font="label2" role="status">
              {paid.size} row{paid.size === 1 ? '' : 's'} paid onchain in this session. The audit
              log has each transaction.
            </Text>
          )}
          {payable.length > 0 && payer && (
            <PayWallet
              rows={payable}
              payer={payer}
              checkBatch={admin.checkBatch}
              recordExecution={admin.recordExecution}
              onPaid={(done) =>
                setPaid((prev) => {
                  const next = new Map(prev);
                  for (const p of done) next.set(p.key, p.link);
                  return next;
                })
              }
            />
          )}
        </VStack>
      </Grid>

      {/* Below the batch: visitors don’t need it, and it isn’t what they came to see. */}
      <PresenterBar
        passcode={admin.passcode}
        onPasscode={admin.setPasscode}
        onReset={async () => {
          const r = await admin.reset();
          if (!r.ok) return r.message;
          setRows([]);
          setProblems([]);
          setPaid(new Map());
          return null;
        }}
      />
    </VStack>
  );
}

function ManualRow({ onAdd }: { onAdd: (row: Omit<BatchRow, 'key' | 'result'>) => void }) {
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [amount, setAmount] = useState('');
  const [memo, setMemo] = useState('');
  const [error, setError] = useState<string | null>(null);

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const parsed = parseUsdcAmount(amount);
    if (!name.trim() || !address.trim()) return setError('Enter a name and an address.');
    if (!parsed.ok) return setError(AMOUNT_ERROR_TEXT[parsed.error]);
    onAdd({ name: name.trim(), address: address.trim(), amount: parsed.value, memo: memo.trim() });
    setName('');
    setAddress('');
    setAmount('');
    setMemo('');
    setError(null);
  };

  return (
    <VStack as="form" gap={1.5} onSubmit={submit} aria-labelledby="manual-row-heading" noValidate>
      <Text as="h3" font="headline" id="manual-row-heading">
        Or add a row
      </Text>
      <TextInput
        label="Payee name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        autoComplete="off"
      />
      <TextInput
        label="Address"
        placeholder="0x…"
        value={address}
        onChange={(e) => setAddress(e.target.value)}
        autoComplete="off"
        spellCheck={false}
      />
      <TextInput
        label="Amount"
        suffix="USDC"
        inputMode="decimal"
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
      />
      <TextInput
        label="Memo (optional)"
        value={memo}
        onChange={(e) => setMemo(e.target.value)}
        autoComplete="off"
      />
      {error && (
        <Text as="p" font="label2" color="fgNegative" role="alert">
          {error}
        </Text>
      )}
      <Box>
        <Button type="submit" variant="secondary">
          Add row
        </Button>
      </Box>
    </VStack>
  );
}
