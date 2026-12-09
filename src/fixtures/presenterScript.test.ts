import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  clampStep,
  DEMO_BUDGET_SECONDS,
  formatClock,
  PRESENTER_QA,
  PRESENTER_STEPS,
  PRESENTER_TARGET_SECONDS,
  REHEARSAL_TX_HASH,
  rehearsalTxUrl,
} from './presenterScript';

const root = join(__dirname, '..', '..');

describe('presenter script (D40)', () => {
  it('every step and every Q&A item opens a page that exists', () => {
    for (const step of [...PRESENTER_STEPS, ...PRESENTER_QA]) {
      const page = join(root, 'src', 'app', ...step.href.split('/').filter(Boolean), 'page.tsx');
      expect(existsSync(page), `${step.id}: ${step.href}`).toBe(true);
    }
  });

  it('step ids are unique and every step has something to do and to say', () => {
    const all = [...PRESENTER_STEPS, ...PRESENTER_QA];
    expect(new Set(all.map((s) => s.id)).size).toBe(all.length);
    for (const s of all) {
      expect(s.doThis.length).toBeGreaterThan(0);
      expect(s.say.length).toBeGreaterThan(0);
    }
  });

  it('the numbers it says out loud are the sourced ones in the README', () => {
    const readme = readFileSync(join(root, 'README.md'), 'utf8');
    const said = [...PRESENTER_STEPS, ...PRESENTER_QA].flatMap((s) => s.say).join(' ');
    for (const figure of said.match(/\$?\d[\d.,]*\s(?:million|billion)/g) ?? []) {
      expect(readme, figure).toContain(figure);
    }
  });

  it('fits the demo in what the 6:00 talk leaves after 2:00 of slides', () => {
    expect(DEMO_BUDGET_SECONDS).toBe(4 * 60);
    expect(PRESENTER_TARGET_SECONDS).toBeLessThanOrEqual(DEMO_BUDGET_SECONDS);
    expect(PRESENTER_STEPS.map((s) => s.targetSeconds)).toEqual([60, 50, 50, 50, 20]);
  });

  it('the scan, dashboard, two-person release and EAS are Q&A only', () => {
    const live = PRESENTER_STEPS.map((s) => s.id);
    for (const id of ['scan', 'dashboard', 'two-person', 'eas']) {
      expect(live).not.toContain(id);
      expect(PRESENTER_QA.map((q) => q.id)).toContain(id);
    }
  });

  it('the payment step has a fallback, and the rehearsal hash is a real tx hash or unset', () => {
    expect(PRESENTER_STEPS.find((s) => s.id === 'pay')?.fallback?.length).toBeGreaterThan(0);
    if (REHEARSAL_TX_HASH !== null) expect(REHEARSAL_TX_HASH).toMatch(/^0x[0-9a-fA-F]{64}$/);
    expect(rehearsalTxUrl(null)).toBeNull();
    expect(rehearsalTxUrl(`0x${'ab'.repeat(32)}`)).toBe(
      `https://base-sepolia.blockscout.com/tx/0x${'ab'.repeat(32)}`,
    );
  });

  it('never says SafeSend stops or prevents scams', () => {
    const said = [...PRESENTER_STEPS, ...PRESENTER_QA].flatMap((s) => s.say).join(' ');
    expect(said).not.toMatch(/(stops|prevents)/i);
  });

  it('clamps steps and formats the clock', () => {
    expect(clampStep(-1)).toBe(0);
    expect(clampStep(99)).toBe(PRESENTER_STEPS.length - 1);
    expect(formatClock(0)).toBe('0:00');
    expect(formatClock(75.9)).toBe('1:15');
    expect(formatClock(-5)).toBe('0:00');
  });
});
