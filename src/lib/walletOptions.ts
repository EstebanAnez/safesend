/**
 * Which wallets to offer (D33). Pure, so the rules are tested without wagmi.
 *
 * - Browser wallets first: each wallet that announces itself (EIP-6963, e.g.
 *   MetaMask's extension or MetaMask mobile's built-in browser) by its own
 *   name; a generic "Browser wallet" only if a provider exists but none
 *   announced itself.
 * - Coinbase Wallet (the Base Account SDK) always, with a note: new Coinbase
 *   Wallet accounts are refused on Base Sepolia (base/account-sdk#363).
 */

export const COINBASE_TESTNET_ISSUE_URL = 'https://github.com/base/account-sdk/issues/363';

export interface ConnectorInfo {
  uid: string;
  id: string;
  name: string;
  type: string;
}

export interface WalletOption {
  uid: string;
  label: string;
  kind: 'browser' | 'coinbase';
}

export function walletOptions(
  connectors: readonly ConnectorInfo[],
  hasInjectedProvider: boolean,
): WalletOption[] {
  const announced = connectors.filter((c) => c.type === 'injected' && c.id !== 'injected');
  const generic = connectors.find((c) => c.type === 'injected' && c.id === 'injected');
  const browser: WalletOption[] = announced.map((c) => ({
    uid: c.uid,
    label: c.name,
    kind: 'browser',
  }));
  if (browser.length === 0 && hasInjectedProvider && generic) {
    browser.push({ uid: generic.uid, label: 'Browser wallet', kind: 'browser' });
  }
  const coinbase = connectors.find((c) => c.type === 'baseAccount');
  return coinbase
    ? [...browser, { uid: coinbase.uid, label: 'Coinbase Wallet', kind: 'coinbase' }]
    : browser;
}
