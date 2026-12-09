import type { Address } from 'viem';
import {
  alertProblemText,
  answerAlert,
  checkAlert,
  checkUnfreeze,
  findAlert,
  unfreeze,
} from '@/payee/alerts';
import type { ChangeAlert, Payee } from '@/payee/types';
import { payeeView } from '@/payee/views';
import type { PayeeView } from '@/payee/views';
import { audit } from './audit';
import type { ServiceResult } from './payeeService';
import type { PayeeStore } from './store/types';

/**
 * "Was this you?" alerts (D35), server side. In the demo there is no email or
 * SMS: the payer's dashboard shows the message that would be sent (a "demo
 * outbox"), behind the passcode. The org state is public, so alert tokens
 * never appear in it.
 */

const fail = (status: number, message: string) => ({ ok: false as const, status, message });

/** What the payee's alert page shows. */
export interface AlertView {
  token: string;
  state: 'open' | 'answered' | 'expired';
  org: { name: string };
  payee: { name: string };
  kind: ChangeAlert['kind'];
  fromAddress: Address | null;
  toAddress: Address;
  createdAt: number;
  answer: 'me' | 'not-me' | null;
}

/** The demo has one org; an alert is found by scanning its payees. */
async function findByToken(
  store: PayeeStore,
  orgId: string,
  token: string,
): Promise<{ payee: Payee; alert: ChangeAlert } | null> {
  for (const payee of await store.listPayees(orgId)) {
    const alert = findAlert(payee, token);
    if (alert) return { payee, alert };
  }
  return null;
}

export async function auditAlertSent(
  store: PayeeStore,
  params: {
    orgId: string;
    payee: Payee;
    kind: ChangeAlert['kind'];
    toAddress: Address;
    now: number;
  },
) {
  await audit(store, {
    orgId: params.orgId,
    kind: 'change-alert-sent',
    payeeId: params.payee.id,
    at: params.now,
    summary: `"Was this you?" for ${params.payee.name} queued in the demo outbox (nothing is sent)`,
    data: { kind: params.kind, to: params.toAddress },
  });
}

export async function getAlertView(
  store: PayeeStore,
  params: { orgId: string; token: string; now: number },
): Promise<AlertView | null> {
  const [org, found] = await Promise.all([
    store.getOrg(params.orgId),
    findByToken(store, params.orgId, params.token),
  ]);
  if (!org || !found) return null;
  const { payee, alert } = found;
  return {
    token: alert.token,
    state: alert.response ? 'answered' : params.now >= alert.expiresAt ? 'expired' : 'open',
    org: { name: org.name },
    payee: { name: payee.name },
    kind: alert.kind,
    fromAddress: alert.fromAddress,
    toAddress: alert.toAddress,
    createdAt: alert.createdAt,
    answer: alert.response?.answer ?? null,
  };
}

export async function answerChangeAlert(
  store: PayeeStore,
  params: { orgId: string; token: string; answer: 'me' | 'not-me'; now: number },
): Promise<ServiceResult<AlertView>> {
  const found = await findByToken(store, params.orgId, params.token);
  const problem = checkAlert(found?.alert ?? null, params.now);
  if (problem || !found)
    return fail(problem === 'answered' ? 409 : 400, alertProblemText(problem ?? 'not-found'));
  // One answer per token (D35): without the claim, "me" and "not me" arriving
  // together could both pass the check, and a "me" saved last would drop the freeze.
  if (!(await store.claimAlertAnswer(found.alert.token))) {
    return fail(409, alertProblemText('answered'));
  }
  // Re-read after winning the claim, so the answer applies to the latest payee.
  const payee = (await store.getPayee(params.orgId, found.payee.id)) ?? found.payee;
  const alert = found.alert;
  await store.savePayee(answerAlert(payee, alert.token, params.answer, params.now));
  await audit(store, {
    orgId: params.orgId,
    kind: params.answer === 'me' ? 'change-confirmed-by-payee' : 'change-reported-by-payee',
    payeeId: payee.id,
    at: params.now,
    summary:
      params.answer === 'me'
        ? `${payee.name} confirmed the address change was them`
        : `${payee.name} reported the address change was NOT them. Payouts frozen${payee.pendingChange ? ' and the waiting change cancelled' : ''}.`,
    data: { kind: alert.kind, from: alert.fromAddress ?? '', to: alert.toAddress },
  });
  const view = await getAlertView(store, params);
  return view ? { ok: true, value: view } : fail(404, alertProblemText('not-found'));
}

export async function unfreezePayee(
  store: PayeeStore,
  params: { orgId: string; payeeId: string; by: string; note: string; now: number },
): Promise<ServiceResult<PayeeView>> {
  const payee = await store.getPayee(params.orgId, params.payeeId);
  if (!payee) return fail(404, 'No such payee.');
  const problem = checkUnfreeze(payee, params);
  if (problem) return fail(400, alertProblemText(problem));
  const updated = unfreeze(payee);
  await store.savePayee(updated);
  await audit(store, {
    orgId: params.orgId,
    kind: 'payee-unfrozen',
    payeeId: payee.id,
    at: params.now,
    summary: `${payee.name}'s payouts unfrozen by ${params.by.trim()}`,
    data: { by: params.by.trim(), note: params.note.trim() },
  });
  return { ok: true, value: payeeView(updated) };
}

/** The demo outbox: the alerts that would have been sent, with their links (passcode only). */
export async function listAlerts(
  store: PayeeStore,
  params: { orgId: string; payeeId: string },
): Promise<ServiceResult<ChangeAlert[]>> {
  const payee = await store.getPayee(params.orgId, params.payeeId);
  if (!payee) return fail(404, 'No such payee.');
  return { ok: true, value: [...(payee.alerts ?? [])].reverse() };
}
