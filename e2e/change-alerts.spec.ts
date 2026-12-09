import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { expect, test } from './fixtures';
import { addPayee, axe, signAsVendor, tokenFrom, uniqueName } from './payeeHelpers';

test('"Was this you?": the payee reports a manual change, payouts freeze, the payer unfreezes', async ({
  page,
}) => {
  await page.goto('/business');
  const name = uniqueName('Marta');
  await signAsVendor(page, tokenFrom(await addPayee(page, name), 'verify'));

  // A payer talked into a manual change: exactly the case the alert is for (D35).
  await page.getByRole('button', { name: `${name} lost their wallet` }).click();
  await page
    .getByLabel('New wallet address')
    .fill(privateKeyToAccount(generatePrivateKey()).address);
  await page.getByLabel('How you confirmed it').fill('Called the number in the email on Dec 9');
  await page.getByLabel('Your name').fill('Carla');
  await page.getByRole('button', { name: 'Re-verify manually' }).click();

  const row = page.getByRole('listitem').filter({ hasText: name });
  await expect(
    row.getByText('“Was this you?” queued in the demo outbox, no answer yet'),
  ).toBeVisible();
  await row.getByRole('button', { name: `Messages to ${name}` }).click();
  await expect(
    page.getByRole('heading', { name: `“Was this you?” messages to ${name}` }),
  ).toBeFocused();
  await axe(page);
  const link = await page
    .getByRole('link', { name: `Open the link as ${name}` })
    .getAttribute('href');
  expect(link).toMatch(/\/business\/alert\//);

  // The real payee opens the message and says it wasn't them.
  await page.goto(link ?? '');
  await expect(page.getByRole('heading', { name: `Was this you, ${name}?` })).toBeVisible();
  await axe(page);
  await page.getByRole('button', { name: 'No, this wasn’t me' }).click();
  await expect(page.getByText('Reported. Your payouts are frozen.')).toBeVisible();

  // Back on the dashboard: frozen until the payer calls them and unfreezes.
  await page.goto('/business');
  const frozen = page.getByRole('listitem').filter({ hasText: name });
  await expect(frozen.getByText('Payouts frozen: payee said “not me”')).toBeVisible();
  await frozen.getByRole('button', { name: `Unfreeze ${name}` }).click();
  await expect(page.getByRole('heading', { name: `Unfreeze ${name}` })).toBeFocused();
  await axe(page);
  await page
    .getByLabel('How you confirmed it')
    .fill('Called +591 2 000 0000 (number on file) on Dec 9');
  await page.getByLabel('Your name').fill('Carla');
  await page.getByRole('button', { name: 'Unfreeze payouts' }).click();
  await expect(frozen.getByText('Payouts frozen: payee said “not me”')).toBeHidden();
});
