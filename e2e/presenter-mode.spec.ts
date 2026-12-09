import { expect, test } from './fixtures';
import { axe } from './payeeHelpers';

test('presenter mode: steps move with buttons and arrow keys, and each opens its page (D40)', async ({
  page,
}) => {
  await page.goto('/business/present');
  await expect(page.getByRole('heading', { level: 1, name: 'Presenter mode' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Present' })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('heading', { level: 2, name: 'The problem' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Previous step' })).toBeDisabled();
  await axe(page);

  await page.getByRole('button', { name: 'Next step' }).click();
  await expect(page.getByRole('heading', { level: 2, name: 'Verify a payee once' })).toBeVisible();

  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('heading', { level: 2, name: 'Check a payout batch' })).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Open /business/payouts in a new tab' }),
  ).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByRole('heading', { level: 2, name: 'Verify a payee once' })).toBeVisible();

  // Typing in the passcode field never changes the step.
  await page.getByLabel('Presenter passcode').press('ArrowRight');
  await expect(page.getByRole('heading', { level: 2, name: 'Verify a payee once' })).toBeVisible();

  await page.getByRole('button', { name: '12. Close honestly' }).click();
  await expect(page.getByRole('heading', { level: 2, name: 'Close honestly' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Next step' })).toBeDisabled();

  await page.getByRole('button', { name: 'Start timer' }).click();
  await expect(page.getByRole('button', { name: 'Pause timer' })).toBeVisible();
  await page.getByRole('button', { name: 'Reset timer' }).click();
  await expect(page.getByRole('timer')).toHaveText('0:00');
});
