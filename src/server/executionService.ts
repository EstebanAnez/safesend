import { formatUnits, isAddressEqual } from 'viem';
import type { Address, Hex } from 'viem';
import { EXPLORER_BASE_URL } from '@/config/chain';
import { formatUsdc } from '@/lib/amount';
import { matchTransfers } from '@/payee/execute';
import type { PayRow } from '@/payee/execute';
import type { ExecutionJson } from '@/payee/views';
import { audit } from './audit';
import type { ReceiptReader } from './chain';
import type { PayeeStore } from './store/types';

/**
 * Recording an executed payout batch (D31). The browser says "transaction X
 * paid these rows"; the server believes only the chain: it reads the receipt
 * itself, counts a row as paid only if a canonical-USDC Transfer from the
 * org's payer to that address for that exact amount is in it, and records each
 * transaction once (claimTransaction is atomic). Paid rows feed the per-payee
 * amount rule (D25) through recordPayout.
 */

export const TX_HASH = /^0x[0-9a-fA-F]{64}$/;

export function explorerTxUrl(txHash: string): string {
  return `${EXPLORER_BASE_URL}/tx/${txHash}`;
}

function isReceiptNotFound(e: unknown): boolean {
  return (
    e instanceof Error &&
    (e.name === 'TransactionReceiptNotFoundError' || e.name === 'TransactionNotFoundError')
  );
}

export async function confirmExecution(
  store: PayeeStore,
  reader: ReceiptReader,
  params: { orgId: string; txHash: Hex; rows: readonly PayRow[]; now: number },
): Promise<ExecutionJson | null> {
  const org = await store.getOrg(params.orgId);
  if (!org) return null;
  const link = explorerTxUrl(params.txHash);

  let receipt: Awaited<ReturnType<ReceiptReader['getTransactionReceipt']>>;
  try {
    receipt = await reader.getTransactionReceipt({ hash: params.txHash });
  } catch (e) {
    if (isReceiptNotFound(e)) return { status: 'pending', txHash: params.txHash, link, rows: [] };
    return { status: 'unavailable', txHash: params.txHash, link, rows: [] };
  }
  if (receipt.status !== 'success') {
    return { status: 'reverted', txHash: params.txHash, link, rows: [] };
  }

  const outcomes = matchTransfers(receipt.logs, org.payerAddress, params.rows);
  const rows = outcomes.map((o) => ({ key: o.key, paid: o.status === 'paid' }));

  if (!(await store.claimTransaction(params.txHash))) {
    return { status: 'already-recorded', txHash: params.txHash, link, rows };
  }

  const payees = await store.listPayees(params.orgId);
  const byKey = new Map(params.rows.map((r) => [r.key, r]));
  for (const outcome of outcomes) {
    if (outcome.status !== 'paid') continue;
    const row = byKey.get(outcome.key);
    if (!row) continue;
    // The payee whose verified address received it. A transfer to an address
    // no payee holds is still logged, but it is not anyone's payout history.
    const payee = payees.find(
      (p) => p.verified && isAddressEqual(p.verified.address, row.address as Address),
    );
    if (payee) await store.recordPayout(params.orgId, { payeeId: payee.id, amount: row.amount });
    await audit(store, {
      orgId: params.orgId,
      kind: 'payout-executed',
      ...(payee ? { payeeId: payee.id } : {}),
      at: params.now,
      summary: `Paid ${formatUsdc(row.amount)} USDC to ${payee?.name ?? row.name} (onchain, Base Sepolia)`,
      data: {
        name: payee?.name ?? row.name,
        address: row.address,
        amountUsdc: formatUnits(row.amount, 6),
        txHash: params.txHash,
        explorer: link,
        payer: org.payerAddress,
      },
    });
  }
  return { status: 'recorded', txHash: params.txHash, link, rows };
}
