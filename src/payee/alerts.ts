import type { Address } from 'viem';
import type { ChangeAlert, Payee } from './types';

/**
 * "Was this you?" alerts (D35). Pure rules; the server makes tokens, stores
 * payees and logs. Key continuity stops an email from changing a wallet, but
 * not someone holding the payee's real phone, or a payer talked into a manual
 * re-verification. A message to the payee's contact on file is a second
 * channel: the real payee can say "this wasn't me", which freezes payouts.
 */

/** Long enough to cover the cooling-off period and a weekend. */
export const ALERT_TTL_SECONDS = 7 * 24 * 60 * 60;
/** An unfreeze note must say how the payer confirmed with the payee. */
export const UNFREEZE_NOTE_MIN_LENGTH = 15;

export function addAlert(
  payee: Payee,
  alert: { token: string; kind: ChangeAlert['kind']; toAddress: Address },
  now: number,
): Payee {
  return {
    ...payee,
    alerts: [
      ...(payee.alerts ?? []),
      {
        ...alert,
        fromAddress: payee.verified?.address ?? null,
        createdAt: now,
        expiresAt: now + ALERT_TTL_SECONDS,
        response: null,
      },
    ],
  };
}

export function findAlert(payee: Payee, token: string): ChangeAlert | null {
  return (payee.alerts ?? []).find((a) => a.token === token) ?? null;
}

export type AlertProblem = 'not-found' | 'expired' | 'answered';

export function checkAlert(alert: ChangeAlert | null, now: number): AlertProblem | null {
  if (!alert) return 'not-found';
  if (alert.response) return 'answered';
  if (now >= alert.expiresAt) return 'expired';
  return null;
}

/**
 * Record the payee's answer. "not-me" freezes the payee and cancels any change
 * still waiting for the new wallet, so it can't complete.
 */
export function answerAlert(
  payee: Payee,
  token: string,
  answer: 'me' | 'not-me',
  now: number,
): Payee {
  const alerts = (payee.alerts ?? []).map((a) =>
    a.token === token ? { ...a, response: { answer, at: now } } : a,
  );
  if (answer === 'me') return { ...payee, alerts };
  return { ...payee, alerts, frozen: { at: now, alertToken: token }, pendingChange: null };
}

export type UnfreezeProblem = 'not-frozen' | 'missing-approver' | 'note-too-short';

export function checkUnfreeze(
  payee: Payee,
  params: { by: string; note: string },
): UnfreezeProblem | null {
  if (!payee.frozen) return 'not-frozen';
  if (!params.by.trim()) return 'missing-approver';
  if (params.note.trim().length < UNFREEZE_NOTE_MIN_LENGTH) return 'note-too-short';
  return null;
}

export function unfreeze(payee: Payee): Payee {
  return { ...payee, frozen: null };
}

export function alertProblemText(p: AlertProblem | UnfreezeProblem): string {
  return {
    'not-found': 'This link is not valid.',
    expired: 'This link has expired. Contact the payer directly if something is wrong.',
    answered: 'This was already answered. Contact the payer directly if something changed.',
    'not-frozen': 'This payee’s payouts aren’t frozen.',
    'missing-approver': 'Say who confirmed it.',
    'note-too-short': `Describe how you confirmed it with the payee, for example "called +1 555 0100 on Dec 9" (at least ${UNFREEZE_NOTE_MIN_LENGTH} characters).`,
  }[p];
}
