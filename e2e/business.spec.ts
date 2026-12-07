import AxeBuilder from '@axe-core/playwright';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { E2E_ADMIN_KEY } from '../playwright.config';
import { verificationTypedData } from '../src/payee/eip712';
import type { InviteView } from '../src/payee/views';
import { expect, test } from './fixtures';
import type { Page } from './fixtures';

async function axe(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(results.violations).toEqual([]);
}

/** Tests share one in-memory server, so each uses its own payee name. */
const uniqueName = (base: string) => `${base} ${Math.random().toString(36).slice(2, 7)}`;

async function addPayee(page: Page, name: string) {
  await page.getByLabel('Presenter passcode').fill(E2E_ADMIN_KEY);
  await page.getByLabel('Payee name').fill(name);
  await page.getByRole('button', { name: 'Add payee and create link' }).click();
  await expect(page.getByRole('heading', { name: `Send this link to ${name}` })).toBeVisible();
  const link = await page.getByText(/\/business\/verify\//).innerText();
  return link.trim();
}

/** Play the vendor: sign the invite with an ephemeral key, exactly as the phone does, via the API. */
async function signAsVendor(page: Page, link: string) {
  const token = decodeURIComponent(link.split('/business/verify/')[1] ?? '');
  const res = await page.request.get(`/api/payee/invite/${encodeURIComponent(token)}`);
  expect(res.ok()).toBe(true);
  const view = (await res.json()) as InviteView;
  const account = privateKeyToAccount(generatePrivateKey());
  const signature = await account.signTypedData(
    verificationTypedData(view.org, view.payee, view.invite, account.address),
  );
  const verify = await page.request.post('/api/payee/verify', {
    data: { token, wallet: account.address, signature },
  });
  return { status: verify.status(), address: account.address, token };
}

test('dashboard: add a payee, they sign, the row turns Verified live, then polling stops', async ({
  page,
}) => {
  await page.goto('/business');
  await expect(page.getByRole('heading', { level: 1, name: 'Andes Imports LLC' })).toBeVisible();
  await expect(page.getByText('Verified (seeded demo data)').first()).toBeVisible();
  await axe(page);

  const name = uniqueName('Rosa Mamani');
  const link = await addPayee(page, name);
  await expect(
    page.getByRole('img', { name: `QR code for ${name}'s verification link` }),
  ).toBeVisible();
  await expect(
    page.getByRole('status').filter({ hasText: `Waiting for ${name} to sign` }),
  ).toBeVisible();
  await axe(page);

  const { status } = await signAsVendor(page, link);
  expect(status).toBe(200);
  await expect(page.getByRole('heading', { name: `${name} is verified` })).toBeVisible({
    timeout: 10_000,
  });
  const row = page.getByRole('listitem').filter({ hasText: name });
  await expect(row.getByText('Verified with signature')).toBeVisible();

  // Polling stops once the payee has verified.
  let polls = 0;
  page.on('request', (r) => {
    if (r.url().includes('/api/payee/state')) polls += 1;
  });
  await page.waitForTimeout(4000);
  expect(polls).toBe(0);
});

test('a link works once: replaying the signature is refused', async ({ page }) => {
  await page.goto('/business');
  const link = await addPayee(page, uniqueName('Carmen'));
  const first = await signAsVendor(page, link);
  expect(first.status).toBe(200);
  // A second submission of a fresh signature on the same, now used, link.
  const second = await signAsVendor(page, link);
  expect(second.status).toBe(409);
});

test('payer actions need the presenter passcode', async ({ page }) => {
  await page.goto('/business');
  await page.getByLabel('Presenter passcode').fill('wrong-passcode');
  await page.getByLabel('Payee name').fill(uniqueName('Nobody'));
  await page.getByRole('button', { name: 'Add payee and create link' }).click();
  await expect(
    page.getByRole('alert').filter({ hasText: 'Wrong or missing presenter passcode.' }),
  ).toBeVisible();
});

test('vendor page: explains the free signature, shows the steps, passes axe; a used link says so', async ({
  page,
  browser,
}) => {
  await page.goto('/business');
  const name = uniqueName('Daniela');
  const link = await addPayee(page, name);
  const vendor = await (await browser.newContext()).newPage();
  await vendor.goto(new URL(link).pathname);
  await expect(
    vendor.getByRole('heading', {
      level: 1,
      name: `Andes Imports LLC wants to pay you as ${name}`,
    }),
  ).toBeVisible();
  await expect(vendor.getByText(/It is not a transaction: no fees/)).toBeVisible();
  await expect(
    vendor.getByRole('button', { name: /Connect a Coinbase smart wallet/ }),
  ).toBeVisible();
  await expect(vendor.getByRole('button', { name: 'Sign and verify' })).toBeDisabled();
  await axe(vendor);

  await signAsVendor(page, link);
  await vendor.reload();
  await expect(
    vendor.getByRole('alert').filter({ hasText: 'This link was already used.' }),
  ).toBeVisible();
});

test('vendor page: an unknown link is explained, not a crash', async ({ page }) => {
  await page.goto('/business/verify/not-a-real-token');
  await expect(page.getByRole('heading', { name: 'This link can’t be used' })).toBeVisible();
  // Scoped by text: Next.js also renders an (empty) route announcer with role=alert.
  await expect(
    page.getByRole('alert').filter({ hasText: 'This link is not valid.' }),
  ).toBeVisible();
});
