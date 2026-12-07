import AxeBuilder from '@axe-core/playwright';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import type { PrivateKeyAccount } from 'viem/accounts';
import { E2E_ADMIN_KEY } from '../playwright.config';
import { changeTypedData, verificationTypedData } from '../src/payee/eip712';
import type { ChangeApproved, ChangeInviteView, InviteView } from '../src/payee/views';
import { expect } from './fixtures';
import type { Page } from './fixtures';

export async function axe(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(results.violations).toEqual([]);
}

/** Tests share one in-memory server, so each uses its own payee name. */
export const uniqueName = (base: string) => `${base} ${Math.random().toString(36).slice(2, 7)}`;

export const tokenFrom = (link: string, kind: 'verify' | 'change') =>
  decodeURIComponent(link.split(`/business/${kind}/`)[1] ?? '');

/** Add a payee from the dashboard; returns the verification link shown. */
export async function addPayee(page: Page, name: string) {
  await page.getByLabel('Presenter passcode').fill(E2E_ADMIN_KEY);
  await page.getByLabel('Payee name').fill(name);
  await page.getByRole('button', { name: 'Add payee and create link' }).click();
  await expect(page.getByRole('heading', { name: `Send this link to ${name}` })).toBeVisible();
  return (await page.getByText(/\/business\/verify\//).innerText()).trim();
}

/** Play the vendor: sign a verification exactly as the phone does, via the API. */
export async function signAsVendor(
  page: Page,
  token: string,
  account: PrivateKeyAccount = privateKeyToAccount(generatePrivateKey()),
) {
  const res = await page.request.get(`/api/payee/invite/${encodeURIComponent(token)}`);
  expect(res.ok()).toBe(true);
  const view = (await res.json()) as InviteView;
  const signature = await account.signTypedData(
    verificationTypedData(view.org, view.payee, view.invite, account.address),
  );
  const verify = await page.request.post('/api/payee/verify', {
    data: { token, wallet: account.address, signature },
  });
  return { status: verify.status(), account };
}

/** Play the payee's CURRENT wallet approving a change to `newAddress`. */
export async function approveChange(
  page: Page,
  token: string,
  current: PrivateKeyAccount,
  newAddress: `0x${string}`,
) {
  const res = await page.request.get(`/api/payee/change/${encodeURIComponent(token)}`);
  expect(res.ok()).toBe(true);
  const view = (await res.json()) as ChangeInviteView;
  const signature = await current.signTypedData(
    changeTypedData(view.org, view.payee, view.invite, current.address, newAddress),
  );
  const r = await page.request.post('/api/payee/change/approve', {
    data: { token, currentWallet: current.address, newAddress, signature },
  });
  return {
    status: r.status(),
    body: (await r.json()) as Partial<ChangeApproved> & { error?: string },
  };
}
