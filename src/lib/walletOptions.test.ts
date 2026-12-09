import { describe, expect, it } from 'vitest';
import { walletOptions } from './walletOptions';

const generic = { uid: 'u1', id: 'injected', name: 'Injected', type: 'injected' };
const metamask = { uid: 'u2', id: 'io.metamask', name: 'MetaMask', type: 'injected' };
const coinbase = { uid: 'u3', id: 'baseAccount', name: 'Base Account', type: 'baseAccount' };

describe('walletOptions (D41)', () => {
  it('offers an announced browser wallet by its own name, then Coinbase Wallet', () => {
    expect(walletOptions([generic, coinbase, metamask], true)).toEqual([
      { uid: 'u2', label: 'MetaMask', kind: 'browser' },
      { uid: 'u3', label: 'Coinbase Wallet', kind: 'coinbase' },
    ]);
  });

  it('falls back to a generic browser wallet when a provider exists but did not announce itself', () => {
    expect(walletOptions([generic, coinbase], true).map((o) => o.label)).toEqual([
      'Browser wallet',
      'Coinbase Wallet',
    ]);
  });

  it('offers no browser wallet when there is none (e.g. iPhone Safari)', () => {
    expect(walletOptions([generic, coinbase], false).map((o) => o.label)).toEqual([
      'Coinbase Wallet',
    ]);
  });
});
