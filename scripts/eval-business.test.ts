import { describe, expect, it } from 'vitest';
import { runBusinessDev } from './eval-business';

describe('business dev set (Payee Check)', () => {
  it('every case gets its intended decision', () => {
    const wrong = runBusinessDev().filter((r) => r.actual !== r.expected);
    expect(wrong).toEqual([]);
  });
});
