import { expect, test } from './fixtures';
import { axe } from './payeeHelpers';

test('presenter mode: steps move with buttons and arrow keys, and each opens its page (D40)', async ({
  page,
}) => {
  await page.goto('/business/present');
  await expect(page.getByRole('heading', { level: 1, name: 'Presenter mode' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Present' })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('heading', { level: 2, name: 'Paste an address' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Previous step' })).toBeDisabled();
  await axe(page);

  await page.getByRole('button', { name: 'Next step' }).click();
  await expect(
    page.getByRole('heading', { level: 2, name: 'Check the payout batch' }),
  ).toBeVisible();

  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('heading', { level: 2, name: 'The blocked row' })).toBeVisible();
  await expect(
    page
      .getByRole('region', { name: 'The blocked row' })
      .getByRole('link', { name: 'Open /business/payouts in a new tab' }),
  ).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await expect(
    page.getByRole('heading', { level: 2, name: 'Check the payout batch' }),
  ).toBeVisible();

  // Typing in the passcode field never changes the step.
  await page.getByLabel('Presenter passcode').press('ArrowRight');
  await expect(
    page.getByRole('heading', { level: 2, name: 'Check the payout batch' }),
  ).toBeVisible();

  await page.getByRole('button', { name: '6. Close honestly' }).click();
  await expect(page.getByRole('heading', { level: 2, name: 'Close honestly' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Next step' })).toBeDisabled();

  // The batch step says what to do with no Wi-Fi; the extras sit in Q&A, outside the timed steps.
  await page.getByRole('button', { name: '2. Check the payout batch' }).click();
  await expect(page.getByRole('heading', { level: 3, name: 'If it fails' })).toBeVisible();
  const qa = page.getByRole('region', { name: 'Q&A only' });
  for (const title of [
    'Verify the phone vendor',
    'Pay the allowed rows, onchain',
    'Scan a real wallet',
    'The risk dashboard',
    'Two-person release',
    'Publish a verification onchain',
  ]) {
    await expect(qa.getByRole('heading', { level: 3, name: title })).toBeVisible();
  }

  await page.getByRole('button', { name: 'Start timer' }).click();
  await expect(page.getByRole('button', { name: 'Pause timer' })).toBeVisible();
  await page.getByRole('button', { name: 'Reset timer' }).click();
  await expect(page.getByRole('timer')).toHaveText('0:00');
});
