import { describe, expect, it } from 'vitest';
import { a } from '@/test/builders';
import {
  addAlert,
  ALERT_TTL_SECONDS,
  answerAlert,
  checkAlert,
  checkUnfreeze,
  findAlert,
  unfreeze,
} from './alerts';
import type { Payee } from './types';

const NOW = 1_800_000_000;
const OLD = a('abcde00000000000000000000000000000098765');
const NEW = a('9f8e7d6c5b4a39281706f5e4d3c2b1a0918273ff');

const payee: Payee = {
  id: 'p1',
  orgId: 'org',
  name: 'Textiles Sucre SRL',
  verified: { address: OLD, verifiedAt: NOW - 100, method: 'signature', signature: '0x01' },
  pendingChange: {
    newAddress: NEW,
    requestedAt: NOW,
    approvalSignature: '0x02',
    completionToken: 'c',
  },
  createdAt: NOW - 100,
};

const alerted = addAlert(payee, { token: 't1', kind: 'change-approved', toAddress: NEW }, NOW);

describe('"Was this you?" alerts (D35)', () => {
  it('records what changed, from what, and when it expires', () => {
    expect(findAlert(alerted, 't1')).toEqual({
      token: 't1',
      kind: 'change-approved',
      fromAddress: OLD,
      toAddress: NEW,
      createdAt: NOW,
      expiresAt: NOW + ALERT_TTL_SECONDS,
      response: null,
    });
    expect(findAlert(alerted, 'nope')).toBeNull();
  });

  it('can be answered once, before it expires', () => {
    const alert = findAlert(alerted, 't1');
    expect(checkAlert(alert, NOW + 1)).toBeNull();
    expect(checkAlert(null, NOW)).toBe('not-found');
    expect(checkAlert(alert, NOW + ALERT_TTL_SECONDS)).toBe('expired');
    const answered = answerAlert(alerted, 't1', 'me', NOW + 5);
    expect(checkAlert(findAlert(answered, 't1'), NOW + 6)).toBe('answered');
  });

  it('"that was me" changes nothing else', () => {
    const r = answerAlert(alerted, 't1', 'me', NOW + 5);
    expect(r.frozen).toBeUndefined();
    expect(r.pendingChange).toEqual(payee.pendingChange);
  });

  it('"this wasn\'t me" freezes payouts and cancels the waiting change', () => {
    const r = answerAlert(alerted, 't1', 'not-me', NOW + 5);
    expect(r.frozen).toEqual({ at: NOW + 5, alertToken: 't1' });
    expect(r.pendingChange).toBeNull();
    expect(findAlert(r, 't1')?.response).toEqual({ answer: 'not-me', at: NOW + 5 });
  });

  it('unfreezing needs who confirmed it and how', () => {
    const frozen = answerAlert(alerted, 't1', 'not-me', NOW + 5);
    expect(checkUnfreeze(payee, { by: 'Carla', note: 'called +591 2 000 0000' })).toBe(
      'not-frozen',
    );
    expect(checkUnfreeze(frozen, { by: ' ', note: 'called +591 2 000 0000' })).toBe(
      'missing-approver',
    );
    expect(checkUnfreeze(frozen, { by: 'Carla', note: 'ok' })).toBe('note-too-short');
    expect(checkUnfreeze(frozen, { by: 'Carla', note: 'called +591 2 000 0000' })).toBeNull();
    expect(unfreeze(frozen).frozen).toBeNull();
  });
});
