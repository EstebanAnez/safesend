import { expect, test } from './fixtures';
import { axe } from './payeeHelpers';

test('presenter mode: steps move with buttons and arrow keys, and each opens its page (D40)', async ({
  page,
}) => {
  await page.goto('/business/present');
  await expect(page.getByRole('heading', { level: 1, name: 'Presenter mode' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Present' })).toHaveAttribute('aria-current', 'page');
  await expect(
    page.getByRole('heading', { level: 2, name: 'Verify the phone vendor' }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Previous step' })).toBeDisabled();
  await axe(page);

  await page.getByRole('button', { name: 'Next step' }).click();
  await expect(
    page.getByRole('heading', { level: 2, name: 'A lookalike in the batch' }),
  ).toBeVisible();

  await page.keyboard.press('ArrowRight');
  await expect(
    page.getByRole('heading', { level: 2, name: 'If the phone was stolen' }),
  ).toBeVisible();
  await expect(
    page
      .getByRole('region', { name: 'If the phone was stolen' })
      .getByRole('link', { name: 'Open /business/payouts in a new tab' }),
  ).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await expect(
    page.getByRole('heading', { level: 2, name: 'A lookalike in the batch' }),
  ).toBeVisible();

  // Typing in the passcode field never changes the step.
  await page.getByLabel('Presenter passcode').press('ArrowRight');
  await expect(
    page.getByRole('heading', { level: 2, name: 'A lookalike in the batch' }),
  ).toBeVisible();

  await page.getByRole('button', { name: '5. Close honestly' }).click();
  await expect(page.getByRole('heading', { level: 2, name: 'Close honestly' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Next step' })).toBeDisabled();

  // The pay step carries the fallback; the extras sit in Q&A, outside the timed steps.
  await page.getByRole('button', { name: '4. Pay the allowed rows' }).click();
  await expect(page.getByRole('heading', { level: 3, name: 'If it fails' })).toBeVisible();
  const qa = page.getByRole('region', { name: 'Q&A only' });
  for (const title of [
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
