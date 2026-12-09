import { E2E_ADMIN_KEY } from '../playwright.config';
import { expect, openMenuOnPhone, test } from './fixtures';
import { axe } from './payeeHelpers';

test('risk dashboard: checked rows show up as decisions and stop reasons (D38)', async ({
  page,
}) => {
  await page.goto('/business/payouts');
  await page.getByLabel('Presenter passcode').fill(E2E_ADMIN_KEY);
  await page.getByRole('button', { name: 'Load the sample batch' }).click();
  await page.getByRole('button', { name: 'Check 8 rows' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Allowed total' }).getByText('1 Do not send'),
  ).toBeVisible();

  await openMenuOnPhone(page);
  await page.getByRole('link', { name: 'Risk dashboard' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Risk dashboard' })).toBeVisible();
  await openMenuOnPhone(page);
  await expect(page.getByRole('link', { name: 'Risk dashboard' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await page.keyboard.press('Escape');
  // Other tests share the server, so check what this batch adds, not exact totals.
  const reasons = page.getByRole('list', { name: 'Reasons, most frequent first' });
  await expect(reasons.getByText('Lookalike of a verified payee')).toBeVisible();
  await expect(reasons.getByText('Unusual amount')).toBeVisible();
  const recent = page.getByRole('list', { name: 'Latest holds and blocks, newest first' });
  await expect(recent.getByText('Andes Freight Co').first()).toBeVisible();
  await axe(page);
});
