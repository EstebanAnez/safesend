import type { TypedDataDefinition } from 'viem';
import type { PrivateKeyAccount } from 'viem/accounts';
import type { Page } from './fixtures';

/**
 * A browser wallet for e2e (D33): an EIP-1193 provider on window.ethereum that
 * also announces itself over EIP-6963, the way MetaMask does. It signs typed
 * data with a throwaway key generated in the test (in Node, via
 * exposeFunction), never sends transactions, and is always on Base Sepolia.
 *
 * `capabilities` is what wallet_getCapabilities answers; omit it to act like
 * a wallet without EIP-5792 (the per-row payment mode).
 */
export async function installMockWallet(
  page: Page,
  opts: {
    address: `0x${string}`;
    signer?: PrivateKeyAccount;
    capabilities?: Record<string, unknown>;
    name?: string;
  },
) {
  const { signer } = opts;
  await page.exposeFunction('__e2eSignTypedData', async (json: string) => {
    if (!signer) throw new Error('This mock wallet cannot sign.');
    const parsed = JSON.parse(json) as TypedDataDefinition & {
      types: Record<string, unknown>;
    };
    // viem derives the domain type itself.
    const types = { ...parsed.types };
    delete types.EIP712Domain;
    return signer.signTypedData({ ...parsed, types } as TypedDataDefinition);
  });
  await page.addInitScript(
    ({ address, capabilities, name }) => {
      const fail = (code: number, message: string) => Object.assign(new Error(message), { code });
      // Like MetaMask: no accounts until the user approves a connection.
      let connected = false;
      const provider = {
        request: async ({ method, params }: { method: string; params?: unknown[] }) => {
          switch (method) {
            case 'eth_requestAccounts':
              connected = true;
              return [address];
            case 'eth_accounts':
              return connected ? [address] : [];
            case 'eth_chainId':
              return '0x14a34';
            case 'net_version':
              return '84532';
            case 'wallet_switchEthereumChain':
            case 'wallet_addEthereumChain':
              return null;
            case 'wallet_requestPermissions':
              connected = true;
              return [{ parentCapability: 'eth_accounts' }];
            case 'wallet_getPermissions':
              return connected ? [{ parentCapability: 'eth_accounts' }] : [];
            case 'wallet_getCapabilities':
              if (capabilities) return capabilities;
              throw fail(4200, 'The method wallet_getCapabilities is not supported.');
            case 'eth_signTypedData_v4': {
              const w = window as unknown as {
                __e2eSignTypedData: (json: string) => Promise<string>;
              };
              return w.__e2eSignTypedData(String(params?.[1]));
            }
            default:
              throw fail(4200, `Mock wallet: ${method} is not supported.`);
          }
        },
        on: () => undefined,
        removeListener: () => undefined,
      };
      (window as unknown as { ethereum: unknown }).ethereum = provider;
      const announce = () =>
        window.dispatchEvent(
          new CustomEvent('eip6963:announceProvider', {
            detail: Object.freeze({
              info: {
                uuid: '00000000-0000-4000-8000-00000000e2e0',
                name,
                icon: 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg"/%3E',
                rdns: 'dev.safesend.e2e',
              },
              provider,
            }),
          }),
        );
      window.addEventListener('eip6963:requestProvider', announce);
      announce();
    },
    { address: opts.address, capabilities: opts.capabilities, name: opts.name ?? 'Test Wallet' },
  );
}
