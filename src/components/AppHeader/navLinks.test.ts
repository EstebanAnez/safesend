import { describe, expect, it } from 'vitest';
import { isCurrent, MAIN_LINKS } from './navLinks';

const currentOn = (path: string) =>
  MAIN_LINKS.filter((l) => isCurrent(l.href, path)).map((l) => l.label);

describe('main links', () => {
  it.each([
    ['/business', ['Payees']],
    ['/business/payouts', ['Payouts']],
    ['/business/insights', ['Risk dashboard']],
    ['/demo/pasanaku', ['Demo']],
    ['/', []],
    ['/business/scan', []],
  ])('%s marks %j', (path, labels) => {
    expect(currentOn(path)).toEqual(labels);
  });
});
