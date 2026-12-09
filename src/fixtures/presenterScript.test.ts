import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  clampStep,
  formatClock,
  PRESENTER_STEPS,
  PRESENTER_TARGET_SECONDS,
} from './presenterScript';

const root = join(__dirname, '..', '..');

describe('presenter script (D40)', () => {
  it('every step opens a page that exists', () => {
    for (const step of PRESENTER_STEPS) {
      const page = join(root, 'src', 'app', ...step.href.split('/').filter(Boolean), 'page.tsx');
      expect(existsSync(page), `${step.id}: ${step.href}`).toBe(true);
    }
  });

  it('step ids are unique and every step has something to do and to say', () => {
    expect(new Set(PRESENTER_STEPS.map((s) => s.id)).size).toBe(PRESENTER_STEPS.length);
    for (const s of PRESENTER_STEPS) {
      expect(s.doThis.length).toBeGreaterThan(0);
      expect(s.say.length).toBeGreaterThan(0);
    }
  });

  it('the numbers it says out loud are the sourced ones in the README', () => {
    const readme = readFileSync(join(root, 'README.md'), 'utf8');
    const said = PRESENTER_STEPS.flatMap((s) => s.say).join(' ');
    for (const figure of said.match(/\$?\d[\d.,]*\s(?:million|billion)/g) ?? []) {
      expect(readme, figure).toContain(figure);
    }
  });

  it('keeps the talk under 10 minutes', () => {
    expect(PRESENTER_TARGET_SECONDS).toBeLessThanOrEqual(10 * 60);
  });

  it('clamps steps and formats the clock', () => {
    expect(clampStep(-1)).toBe(0);
    expect(clampStep(99)).toBe(PRESENTER_STEPS.length - 1);
    expect(formatClock(0)).toBe('0:00');
    expect(formatClock(75.9)).toBe('1:15');
    expect(formatClock(-5)).toBe('0:00');
  });
});
