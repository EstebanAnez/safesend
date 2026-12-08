import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { E2E_ADMIN_KEY } from '../playwright.config';
import { expect, test } from './fixtures';
import { installMockWallet } from './mockWallet';
import { addPayee, axe, uniqueName } from './payeeHelpers';

test('vendor verifies with a browser wallet, end to end through the page (D33)', async ({
  page,
  browser,
}) => {
  await page.goto('/business');
  const name = uniqueName('Wara Condori');
  const link = await addPayee(page, name);

  // The vendor's phone: a browser wallet (as inside MetaMask mobile), its own key.
  const vendor = privateKeyToAccount(generatePrivateKey());
  const phoneContext = await browser.newContext({ baseURL: new URL(link).origin });
  const phone = await phoneContext.newPage();
  await installMockWallet(phone, { address: vendor.address, signer: vendor });
  await phone.goto(new URL(link).pathname);
  await phone.locator('html[data-hydrated]').waitFor();
  await expect(phone.getByRole('button', { name: 'Connect Test Wallet' })).toBeVisible();
  await expect(phone.getByRole('button', { name: 'Connect Coinbase Wallet' })).toBeVisible();
  await expect(phone.getByRole('link', { name: 'Coinbase issue #363' })).toBeVisible();
  await axe(phone);
  await phone.getByRole('button', { name: 'Connect Test Wallet' }).click();
  await phone.getByRole('button', { name: 'Sign and verify' }).click();
  await expect(phone.getByRole('heading', { name: 'You’re verified' })).toBeVisible();

  await expect(page.getByRole('heading', { name: `${name} is verified` })).toBeVisible({
    timeout: 10_000,
  });
  await phoneContext.close();
});

test('without a browser wallet, the page says how to get one (iPhone Safari case)', async ({
  page,
}) => {
  await page.goto('/business');
  const link = await addPayee(page, uniqueName('Sin Billetera'));
  await page.goto(new URL(link).pathname);
  await expect(page.getByText('No browser wallet found here.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Connect Coinbase Wallet' })).toBeVisible();
});

for (const [label, capabilities, text] of [
  [
    'one approval when the wallet batches',
    { '0x14a34': { atomic: { status: 'supported' } } },
    'Your wallet pays every row in one approval.',
  ],
  [
    'one approval after a smart-account upgrade',
    { '0x14a34': { atomic: { status: 'ready' } } },
    /after it asks once to upgrade this account to a smart account/,
  ],
  ['one approval per row when it cannot batch', undefined, /one approval per row \(3 approvals\)/],
] as const) {
  test(`pay panel states the approval mode before signing: ${label}`, async ({ page }) => {
    // The payer the server is configured with (DEMO_PAYER_ADDRESS, or the fixture's placeholder).
    const state = (await (await page.request.get('/api/payee/state')).json()) as {
      org: { payerAddress: `0x${string}` };
    };
    await installMockWallet(page, {
      address: state.org.payerAddress,
      ...(capabilities ? { capabilities } : {}),
    });
    await page.goto('/business/payouts');
    await page.getByLabel('Presenter passcode').fill(E2E_ADMIN_KEY);
    await page.getByRole('button', { name: 'Load the sample batch' }).click();
    await page.getByRole('button', { name: 'Check 8 rows' }).click();
    const pay = page.getByRole('region', { name: 'Pay the allowed rows' });
    await pay.getByRole('button', { name: 'Connect Test Wallet' }).click();
    await expect(pay.getByText(text)).toBeVisible();
    await expect(pay.getByRole('button', { name: /^Pay 3 rows/ })).toBeEnabled();
    await axe(page);
  });
}
