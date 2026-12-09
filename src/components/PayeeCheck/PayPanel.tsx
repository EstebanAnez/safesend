'use client';

import { useCallback, useMemo } from 'react';
import { Button } from '@coinbase/cds-web/buttons';
import { Box, HStack, VStack } from '@coinbase/cds-web/layout';
import { Link, Text } from '@coinbase/cds-web/typography';
import { formatUnits, getAddress, isAddress } from 'viem';
import type { Address, Hex } from 'viem';
import { useWallet } from '@/hooks/useWallet';
import { usePayBatch } from '@/hooks/usePayBatch';
import type { BatchRowRequest } from '@/hooks/usePayeeAdmin';
import { formatUsdc } from '@/lib/amount';
import type { FreshCheck, PayRow } from '@/payee/execute';
import type { PayMode } from '@/payee/payFlow';
import type { CheckResultJson, ExecutionJson } from '@/payee/views';
import { sameAddress } from '@/risk/address';
import { displayAddress } from '@/risk/names';
import type { BatchRow } from './PayoutRowCard';
import { WalletPicker } from './WalletPicker';

type Result<T> = { ok: true; value: T } | { ok: false; message: string };

export interface PayPanelProps {
  /** Rows currently ALLOW and not yet paid. */
  rows: readonly BatchRow[];
  payer: Address;
  checkBatch: (
    rows: BatchRowRequest[],
  ) => Promise<Result<{ results: { key: string; result: CheckResultJson }[] }>>;
  recordExecution: (
    txHash: string,
    rows: { key: string; name: string; address: string; amount: string }[],
  ) => Promise<Result<ExecutionJson>>;
  onPaid: (paid: { key: string; link: string }[]) => void;
}

const wire = (r: PayRow) => ({
  key: r.key,
  name: r.name,
  address: r.address,
  amount: formatUnits(r.amount, 6),
});

const statusText = (
  kind: 'checking' | 'signing' | 'confirming' | 'recording',
  mode: PayMode | null,
  n: number,
) =>
  ({
    checking: 'Checking every row again before anything is signed…',
    signing:
      mode === 'per-row'
        ? `Approve each payment in your wallet: ${n} approval${n === 1 ? '' : 's'}, one per row.`
        : 'Approve the payment in your wallet.',
    confirming: 'Sent. Waiting for Base Sepolia to confirm it…',
    recording: 'Confirmed. Reading the transaction and recording what it paid…',
  })[kind];

/** What the payer will be asked to approve, stated before signing (D41). Never assumed. */
function modeText(mode: PayMode | null, n: number): string {
  if (mode === 'one-approval') return 'Your wallet pays every row in one approval.';
  if (mode === 'one-approval-after-upgrade')
    return 'Your wallet pays every row in one approval, after it asks once to upgrade this account to a smart account.';
  if (mode === 'per-row')
    return `This wallet can’t batch payments here, so it asks for one approval per row (${n} approval${n === 1 ? '' : 's'}).`;
  return 'Checking how this wallet approves payments…';
}

/**
 * Pays the allowed rows from the payer's wallet (D31): in one approval when the
 * wallet can batch, otherwise one approval per row (D41).
 * Testnet only. Every row is checked again immediately before signing, and
 * what counts as paid is what the server reads from the chain.
 */
export function PayPanel({ rows, payer, checkBatch, recordExecution, onPaid }: PayPanelProps) {
  const wallet = useWallet();

  const payRows: PayRow[] = useMemo(
    () =>
      rows
        .filter((r) => isAddress(r.address, { strict: false }))
        .map((r) => ({
          key: r.key,
          name: r.name,
          address: getAddress(r.address),
          amount: r.amount,
        })),
    [rows],
  );
  const total = payRows.reduce((s, r) => s + r.amount, 0n);

  const recheck = useCallback(
    async (toCheck: readonly PayRow[]): Promise<FreshCheck[] | string> => {
      const r = await checkBatch(toCheck.map(wire));
      if (!r.ok) return r.message;
      const byKey = new Map(toCheck.map((x) => [x.key, x]));
      return r.value.results.flatMap(({ key, result }) => {
        const sent = byKey.get(key);
        return sent
          ? [{ key, decision: result.decision, address: sent.address, amount: sent.amount }]
          : [];
      });
    },
    [checkBatch],
  );

  const record = useCallback(
    async (txHash: Hex, paid: readonly PayRow[]): Promise<ExecutionJson | string> => {
      const r = await recordExecution(txHash, paid.map(wire));
      return r.ok ? r.value : r.message;
    },
    [recordExecution],
  );

  const { phase, pay, reset, mode, switchToPerRow } = usePayBatch({ payer, recheck, record });
  const busy =
    phase.kind === 'checking' ||
    phase.kind === 'signing' ||
    phase.kind === 'confirming' ||
    phase.kind === 'recording';
  const wrongWallet = Boolean(wallet.address && !sameAddress(wallet.address, payer));
  const nameOf = (key: string) => rows.find((r) => r.key === key)?.name ?? key;

  const start = async () => {
    const end = await pay(payRows);
    if (end.kind === 'done') {
      const link = end.outcome.transactions.find((t) => t.link)?.link ?? '';
      onPaid(end.outcome.paidKeys.map((key) => ({ key, link })));
    }
  };

  return (
    <VStack
      gap={1.5}
      as="section"
      aria-labelledby="pay-heading"
      bordered
      borderRadius={300}
      padding={2}
    >
      <Text as="h3" font="headline" id="pay-heading">
        Pay the allowed rows
      </Text>
      <Text as="p" font="body" color="fgMuted">
        {payRows.length} row{payRows.length === 1 ? '' : 's'}, {formatUsdc(total)} USDC, from the
        payer wallet {displayAddress(payer)} on Base Sepolia (testnet USDC). Every row is checked
        again just before you sign.
      </Text>

      {wallet.address ? (
        <HStack gap={1} alignItems="center" flexWrap="wrap">
          <Text as="p" font="label2">
            Connected:{' '}
            <Text as="span" font="label2" mono>
              {displayAddress(wallet.address)}
            </Text>
          </Text>
          <Button variant="secondary" compact onClick={() => wallet.disconnect()} disabled={busy}>
            Disconnect
          </Button>
        </HStack>
      ) : (
        <WalletPicker
          options={wallet.options}
          onConnect={(uid) => void wallet.connectWallet(uid)}
          connecting={wallet.connecting}
        />
      )}

      {wallet.address && !wrongWallet && (
        <Text as="p" font="label2">
          {modeText(mode, payRows.length)}
        </Text>
      )}

      {wrongWallet && (
        <Text as="p" font="label2" color="fgNegative" role="alert">
          This is not the payer wallet. Payouts can only be sent from {displayAddress(payer)}.
        </Text>
      )}

      {phase.kind !== 'done' && (
        <Box>
          <Button
            onClick={() => void start()}
            disabled={!wallet.address || wrongWallet || !mode || payRows.length === 0 || busy}
            loading={busy}
          >
            {`Pay ${payRows.length} row${payRows.length === 1 ? '' : 's'} (${formatUsdc(total)} USDC)`}
          </Button>
        </Box>
      )}

      <div role="status">
        {busy && (
          <Text as="p" font="label2">
            {statusText(phase.kind, mode, payRows.length)}
          </Text>
        )}
      </div>

      {phase.kind === 'aborted' && (
        <VStack gap={0.5} role="alert">
          <Text as="p" font="label1" color="fgNegative">
            Nothing was sent. These rows changed since you checked them:
          </Text>
          {phase.problems.map((p) => (
            <Text as="p" font="label2" key={p.key || p.reason}>
              {p.name ? `${p.name}: ` : ''}
              {p.reason}
            </Text>
          ))}
          <Text as="p" font="label2">
            Check the batch again and review the new decisions.
          </Text>
        </VStack>
      )}

      {phase.kind === 'failed' && (
        <VStack gap={1}>
          <Text as="p" font="label2" color="fgNegative" role="alert">
            {phase.message}
          </Text>
          {phase.offerPerRow && (
            <Box>
              <Button variant="secondary" onClick={switchToPerRow}>
                Pay with one approval per row instead
              </Button>
            </Box>
          )}
        </VStack>
      )}

      {phase.kind === 'done' && (
        <VStack gap={1}>
          <Text as="p" font="label1">
            {phase.outcome.paidKeys.length > 0
              ? `Paid: ${phase.outcome.paidKeys.map(nameOf).join(', ')}.`
              : 'The transaction paid none of these rows.'}
          </Text>
          {phase.outcome.unpaidKeys.length > 0 && (
            <Text as="p" font="label2" color="fgNegative" role="alert">
              Not found in the transaction: {phase.outcome.unpaidKeys.map(nameOf).join(', ')}. Check
              the explorer before paying them again.
            </Text>
          )}
          {phase.outcome.transactions.map((t) => (
            <Text as="p" font="label2" key={t.txHash}>
              {t.link ? (
                <Link href={t.link} openInNewWindow>
                  View transaction {t.txHash.slice(0, 10)}… on the explorer
                </Link>
              ) : (
                `Transaction ${t.txHash.slice(0, 10)}…`
              )}
              {t.status === 'already-recorded' ? ' (already recorded)' : ''}
              {t.status === 'unavailable'
                ? ' (could not be recorded yet; check the audit log)'
                : ''}
            </Text>
          ))}
          <Box>
            <Button variant="secondary" onClick={reset}>
              Done
            </Button>
          </Box>
        </VStack>
      )}
    </VStack>
  );
}
