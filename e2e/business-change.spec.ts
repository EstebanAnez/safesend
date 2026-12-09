import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { expect, test } from './fixtures';
import { addPayee, approveChange, axe, signAsVendor, tokenFrom, uniqueName } from './payeeHelpers';

test('change of address: old wallet approves, new wallet verifies, the dashboard follows live', async ({
  page,
}) => {
  await page.goto('/business');
  const name = uniqueName('Rosa');
  const link = await addPayee(page, name);
  const { account: oldWallet } = await signAsVendor(page, tokenFrom(link, 'verify'));
  await expect(page.getByRole('heading', { name: `${name} is verified` })).toBeVisible({
    timeout: 10_000,
  });

  await page.getByRole('button', { name: `Change address for ${name}` }).click();
  await expect(
    page.getByRole('heading', { name: `Send this change link to ${name}` }),
  ).toBeVisible();
  await expect(
    page.getByRole('img', { name: `QR code for ${name}'s address change link` }),
  ).toBeVisible();
  await axe(page);
  const changeToken = tokenFrom(await page.getByText(/\/business\/change\//).innerText(), 'change');

  // An attacker's wallet can't approve it.
  const attacker = privateKeyToAccount(generatePrivateKey());
  expect((await approveChange(page, changeToken, attacker, attacker.address)).status).toBe(400);

  // The verified wallet approves; payouts don't move yet.
  const newWallet = privateKeyToAccount(generatePrivateKey());
  const approved = await approveChange(page, changeToken, oldWallet, newWallet.address);
  expect(approved.status).toBe(200);
  await expect(
    page
      .getByRole('status')
      .filter({ hasText: 'Approved by the current wallet. Waiting for the new wallet' }),
  ).toBeVisible({ timeout: 10_000 });
  const row = page.getByRole('listitem').filter({ hasText: name });
  await expect(row.getByText('Address change pending')).toBeVisible();

  // The new wallet verifies through the completion link: the change is done.
  const done = await signAsVendor(page, approved.body.completionToken ?? '', newWallet);
  expect(done.status).toBe(200);
  await expect(page.getByRole('heading', { name: `${name} moved to a new address` })).toBeVisible({
    timeout: 10_000,
  });
  await expect(row.getByText('Verified with signature')).toBeVisible();
  // A replaced address waits 48 hours before it can be paid (D32).
  await expect(row.getByText('Cooling off')).toBeVisible();
  await expect(row.getByText(/^Payable from /)).toBeVisible();
});

test('vendor change page: needs the verified wallet, warns about approving for someone else, passes axe', async ({
  page,
  browser,
}) => {
  await page.goto('/business');
  const name = uniqueName('Carmen');
  await signAsVendor(page, tokenFrom(await addPayee(page, name), 'verify'));
  await page.getByRole('button', { name: `Change address for ${name}` }).click();
  const link = (await page.getByText(/\/business\/change\//).innerText()).trim();

  const phone = await (await browser.newContext()).newPage();
  await phone.goto(new URL(link).pathname);
  await expect(
    phone.getByRole('heading', { level: 1, name: `Change where Andes Imports LLC pays ${name}` }),
  ).toBeVisible();
  await expect(phone.getByText(/an email alone can’t change where you are paid/)).toBeVisible();
  await expect(phone.getByText('Only approve a wallet you control')).toBeVisible();
  await expect(phone.getByRole('button', { name: 'Sign to approve the change' })).toBeDisabled();
  await axe(phone);
});

test('lost wallet: manual re-verification needs a real note and shows as weaker', async ({
  page,
}) => {
  await page.goto('/business');
  const name = uniqueName('Daniela');
  await signAsVendor(page, tokenFrom(await addPayee(page, name), 'verify'));
  await page.getByRole('button', { name: `${name} lost their wallet` }).click();
  await expect(page.getByRole('heading', { name: `${name} lost their wallet` })).toBeFocused();
  await expect(page.getByText('Weaker than a signature')).toBeVisible();
  await axe(page);

  await page
    .getByLabel('New wallet address')
    .fill(privateKeyToAccount(generatePrivateKey()).address);
  await page.getByLabel('How you confirmed it').fill('called');
  await page.getByLabel('Your name').fill('Carla');
  await page.getByRole('button', { name: 'Re-verify manually' }).click();
  await expect(
    page.getByRole('alert').filter({ hasText: /Describe how you confirmed it/ }),
  ).toBeVisible();

  await page
    .getByLabel('How you confirmed it')
    .fill('Called +591 2 000 0000 (number on file) on Dec 9');
  await page.getByRole('button', { name: 'Re-verify manually' }).click();
  const row = page.getByRole('listitem').filter({ hasText: name });
  await expect(row.getByText('Verified manually (weaker)')).toBeVisible();
  await expect(row.getByText('Cooling off')).toBeVisible();
});
