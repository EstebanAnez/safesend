import { formatUnits } from 'viem';
import { formatUsdc } from '@/lib/amount';
import { checkPayout, releaseComplete, sameApprover } from '@/payee/payout';
import type { AmountRelease, PayoutRow } from '@/payee/payout';
import type { CheckResultJson, ReasonJson } from '@/payee/views';
import { DEFAULT_RISK_CONFIG } from '@/risk/config';
import { audit } from './audit';
import type { PayeeStore } from './store/types';

/**
 * Server side of the payout check (D29): decides each row with the pure
 * policy, logs every decision with the engine version, and returns JSON-safe
 * results (amounts as strings; only the comparison the UI needs).
 */

export interface BatchRowInput {
  /** Client-side key for the row (e.g. the CSV line), echoed back. */
  key: string;
  name?: string;
  payeeId?: string;
  address: string;
  amount: bigint;
  memo?: string;
  /** Set when an approver released this row's amount HOLD (two approvers from 1,000 USDC, D37). */
  amountRelease?: AmountRelease;
}

function toJson(result: ReturnType<typeof checkPayout>): CheckResultJson {
  return {
    decision: result.decision,
    reasons: result.reasons.map((r) => {
      const base: ReasonJson = {
        code: String(r.code),
        severity: r.severity,
        title: r.title,
        explanation: r.explanation,
      };
      if (r.evidence?.kind === 'lookalike') {
        base.comparison = r.evidence.comparison;
        if (r.evidence.anchor.kind === 'contact')
          base.imitatedName = r.evidence.anchor.contact.name;
      }
      return base;
    }),
    payee: result.payee,
    verifiedAddress: result.verifiedAddress,
    verifiedAt: result.verifiedAt,
    verificationMethod: result.verificationMethod,
    recoverTo: result.recoverTo,
  };
}

export async function checkRows(
  store: PayeeStore,
  params: {
    orgId: string;
    rows: readonly BatchRowInput[];
    source: 'dashboard' | 'api';
    now: number;
  },
): Promise<{ key: string; result: CheckResultJson }[] | null> {
  const [org, payees, history] = await Promise.all([
    store.getOrg(params.orgId),
    store.listPayees(params.orgId),
    store.listPayouts(params.orgId),
  ]);
  if (!org) return null;
  const out: { key: string; result: CheckResultJson }[] = [];
  for (const input of params.rows) {
    const row: PayoutRow = {
      address: input.address,
      amount: input.amount,
      ...(input.name ? { name: input.name } : {}),
      ...(input.payeeId ? { payeeId: input.payeeId } : {}),
      ...(input.memo ? { memo: input.memo } : {}),
    };
    const result = checkPayout(row, {
      org,
      payees,
      history,
      config: DEFAULT_RISK_CONFIG,
      now: params.now,
      ...(input.amountRelease ? { amountRelease: input.amountRelease } : {}),
    });
    const json = toJson(result);
    await audit(store, {
      orgId: org.id,
      kind: 'payout-decision',
      ...(result.payee ? { payeeId: result.payee.id } : {}),
      at: params.now,
      summary: `${result.decision}: ${formatUsdc(input.amount)} USDC to ${input.name ?? result.payee?.name ?? 'unknown payee'} (${json.reasons[0]?.title ?? ''})`,
      data: {
        source: params.source,
        decision: result.decision,
        name: input.name ?? '',
        address: input.address.slice(0, 64),
        amountUsdc: plainUsdc(input.amount),
        memo: (input.memo ?? '').slice(0, 120),
        reasons: json.reasons.map((r) => r.code).join(' '),
      },
    });
    out.push({ key: input.key, result: json });
  }
  return out;
}

/**
 * An approver releases an amount HOLD (and only that). Logged with who and why.
 * From TWO_PERSON_RELEASE_MIN up, the first approval is logged on its own and
 * the release needs a second, different approver (D37).
 */
export async function recordRelease(
  store: PayeeStore,
  params: {
    orgId: string;
    name: string;
    address: string;
    amount: bigint;
    by: string;
    why: string;
    secondBy?: string;
    now: number;
  },
): Promise<{ ok: true } | { ok: false; message: string }> {
  const by = params.by.trim();
  const why = params.why.trim();
  const secondBy = params.secondBy?.trim() ?? '';
  if (!by) return { ok: false, message: 'Say who approved the release.' };
  if (why.length < 10)
    return { ok: false, message: 'Say why the amount is expected (at least 10 characters).' };
  if (secondBy && sameApprover(by, secondBy)) {
    return {
      ok: false,
      message: `The second approver must be someone other than ${by}.`,
    };
  }
  const complete = releaseComplete(params.amount, { by, why, secondBy });
  const amount = `${formatUsdc(params.amount)} USDC to ${params.name}`;
  await audit(store, {
    orgId: params.orgId,
    kind: complete ? 'payout-released' : 'payout-release-approved',
    at: params.now,
    summary: complete
      ? `Amount HOLD released by ${secondBy ? `${by} and ${secondBy}` : by}: ${amount}`
      : `First approval by ${by}, waiting for a second approver: ${amount}`,
    data: {
      name: params.name,
      address: params.address.slice(0, 64),
      amountUsdc: plainUsdc(params.amount),
      by,
      why,
      ...(secondBy ? { secondBy } : {}),
    },
  });
  return { ok: true };
}

/** Machine-readable USDC for the audit log ("1200.5", no thousands separator). */
function plainUsdc(amount: bigint): string {
  return formatUnits(amount, 6);
}
