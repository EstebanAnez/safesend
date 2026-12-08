import { isAddressEqual } from 'viem';
import type { Address, Hex } from 'viem';
import { formatUsdc } from '@/lib/amount';
import { buildTransferCalls, reverifyBeforeSigning } from './execute';
import type { FreshCheck, PayRow } from './execute';
import type { ExecutionJson } from './views';

/**
 * The order of a payout execution (D31), with every side effect injected so
 * it can be tested without a wallet or a chain:
 *
 *   re-check every row → right wallet? → enough USDC? → one approval
 *   (EIP-5792 sendCalls) → wait until mined → the server reads the receipt
 *   and records what was paid.
 *
 * Anything that fails before the approval sends nothing.
 */

export type PayPhase =
  | { kind: 'idle' }
  | { kind: 'checking' }
  | { kind: 'signing' }
  | { kind: 'confirming' }
  | { kind: 'recording' }
  | { kind: 'aborted'; problems: { key: string; name: string; reason: string }[] }
  | { kind: 'failed'; message: string }
  | { kind: 'done'; outcome: PayOutcome };

export interface PayOutcome {
  transactions: { txHash: string; link: string; status: ExecutionJson['status'] }[];
  paidKeys: string[];
  unpaidKeys: string[];
}

export interface PayDeps {
  /** A fresh server check of the rows, or an error message. */
  recheck(rows: readonly PayRow[]): Promise<FreshCheck[] | string>;
  connectedAddress(): Address | undefined;
  /** USDC base units held by the address, or null if it couldn't be read. */
  usdcBalance(address: Address): Promise<bigint | null>;
  /** Asks the wallet for one approval. Returns the call-batch id, or throws. */
  sendCalls(calls: { to: Address; data: Hex }[]): Promise<string>;
  /** Waits until mined. Throws on timeout. */
  waitForCalls(id: string): Promise<{ status: 'success' | 'failure'; txHashes: Hex[] }>;
  /** Server confirmation of one transaction, or an error message. */
  record(txHash: Hex, rows: readonly PayRow[]): Promise<ExecutionJson | string>;
  onPhase(phase: PayPhase): void;
}

const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

export async function executePayment(
  reviewed: readonly PayRow[],
  payer: Address,
  deps: PayDeps,
): Promise<PayPhase> {
  const finish = (phase: PayPhase) => {
    deps.onPhase(phase);
    return phase;
  };

  deps.onPhase({ kind: 'checking' });
  const fresh = await deps.recheck(reviewed);
  if (typeof fresh === 'string') return finish({ kind: 'failed', message: fresh });
  const verified = reverifyBeforeSigning(reviewed, fresh);
  if (!verified.ok) return finish({ kind: 'aborted', problems: verified.problems });

  const from = deps.connectedAddress();
  if (!from) return finish({ kind: 'failed', message: 'Connect the payer wallet first.' });
  if (!isAddressEqual(from, payer)) {
    return finish({
      kind: 'failed',
      message: `This wallet (${short(from)}) is not the payer wallet (${short(payer)}). Switch to the payer wallet and try again.`,
    });
  }

  const total = verified.rows.reduce((s, r) => s + r.amount, 0n);
  const balance = await deps.usdcBalance(from);
  if (balance === null) {
    return finish({ kind: 'failed', message: 'The USDC balance could not be read. Try again.' });
  }
  if (balance < total) {
    return finish({
      kind: 'failed',
      message: `Not enough USDC: the batch needs ${formatUsdc(total)} and the wallet holds ${formatUsdc(balance)}.`,
    });
  }

  deps.onPhase({ kind: 'signing' });
  let id: string;
  try {
    id = await deps.sendCalls(buildTransferCalls(verified.rows));
  } catch {
    return finish({
      kind: 'failed',
      message: 'The wallet did not send the payment (cancelled or failed). Nothing was paid.',
    });
  }

  deps.onPhase({ kind: 'confirming' });
  let mined: { status: 'success' | 'failure'; txHashes: Hex[] };
  try {
    mined = await deps.waitForCalls(id);
  } catch {
    return finish({
      kind: 'failed',
      message:
        'The payment was sent but not confirmed in time. Check the audit log or the explorer before paying again.',
    });
  }
  if (mined.status === 'failure' && mined.txHashes.length === 0) {
    return finish({ kind: 'failed', message: 'The payment failed onchain. Nothing was paid.' });
  }

  // Record every transaction (one with EIP-5792; one per row if the wallet
  // fell back to sequential sends). A row is paid if any transaction paid it.
  deps.onPhase({ kind: 'recording' });
  const transactions: PayOutcome['transactions'] = [];
  const paid = new Set<string>();
  for (const txHash of mined.txHashes) {
    const r = await deps.record(txHash, verified.rows);
    if (typeof r === 'string') {
      transactions.push({ txHash, link: '', status: 'unavailable' });
      continue;
    }
    transactions.push({ txHash, link: r.link, status: r.status });
    for (const row of r.rows) if (row.paid) paid.add(row.key);
  }
  const keys = verified.rows.map((r) => r.key);
  return finish({
    kind: 'done',
    outcome: {
      transactions,
      paidKeys: keys.filter((k) => paid.has(k)),
      unpaidKeys: keys.filter((k) => !paid.has(k)),
    },
  });
}
