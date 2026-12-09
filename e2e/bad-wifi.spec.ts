import type { BrowserContext } from '@playwright/test';
import { E2E_ADMIN_KEY } from '../playwright.config';
import { expect, openMenuOnPhone, test } from './fixtures';
import type { Page } from './fixtures';
import { axe } from './payeeHelpers';

/**
 * The stage path on bad Wi-Fi (D45): homepage paste check, payout batch, Block
 * view, audit log. Every failure must say so; none may be a blank screen or an
 * endless spinner.
 *
 * The browser never calls Upstash, so "Upstash is down" reaches it as our own
 * API failing. Both are blocked here: the outside hosts, and /api.
 */
const OUTSIDE = /upstash\.io|blockscout\.com|sepolia\.base\.org|base\.org|coinbase\.com|publicnode/;

async function blockOutside(context: BrowserContext) {
  await context.route(OUTSIDE, (route) => route.abort('internetdisconnected'));
}

/** Steps 1 to 3 of the stage demo, which must work whatever the network does. */
async function pasteCheckThenBatch(page: Page) {
  const check = page.getByRole('region', { name: 'Paste any address' });
  await check.getByRole('button', { name: 'A lookalike' }).click();
  await expect(check.locator('[aria-live="polite"]')).toContainText('Do not send');

  await page.getByRole('link', { name: 'Try the payout check' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Payout check' })).toBeVisible();
  await page.getByRole('button', { name: 'Load the sample batch' }).click();
  await page.getByRole('button', { name: 'Check 8 rows' }).click();
}

async function expectCheckedHere(page: Page) {
  const summary = page.getByRole('status').filter({ hasText: 'Allowed total' });
  // Longer than the page's own timeout, so the fallback gets its chance.
  await expect(summary.getByText('3 Verified payee')).toBeVisible({ timeout: 12_000 });
  await expect(summary.getByText('4 Needs approval')).toBeVisible();
  await expect(summary.getByText('1 Do not send')).toBeVisible();
  await expect(page.getByText(/aren’t in the audit log and can’t be paid/)).toBeVisible();
  // A row checked here is never payable.
  await expect(page.getByRole('region', { name: 'Pay the allowed rows' })).toHaveCount(0);

  const blocked = page
    .getByRole('list', { name: 'Payout rows' })
    .getByRole('listitem')
    .filter({ hasText: 'address from email of Dec 6' });
  await expect(blocked.getByText('Same start and end. Different middle.')).toBeVisible();
  await blocked.getByRole('button', { name: 'Send to Textiles Sucre SRL instead' }).click();
  await expect(blocked.getByText('Verified payee', { exact: true })).toBeVisible({
    timeout: 12_000,
  });
}

async function auditLogSaysItFailed(page: Page, message: RegExp) {
  await openMenuOnPhone(page);
  await page.getByRole('link', { name: 'Audit', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Audit log' })).toBeVisible();
  const alert = page.getByRole('alert').filter({ hasText: 'The audit log didn’t load' });
  await expect(alert).toBeVisible({ timeout: 20_000 });
  await expect(alert).toContainText(message);
}

async function typePasscode(page: Page) {
  await page.goto('/business/payouts');
  await page.getByLabel('Presenter passcode').fill(E2E_ADMIN_KEY);
  await page.goto('/');
}

test('stage path with Upstash, the RPC, Blockscout and our API all unreachable', async ({
  page,
  context,
}) => {
  await typePasscode(page);
  await blockOutside(context);
  await context.route('**/api/**', (route) => route.abort('internetdisconnected'));

  await pasteCheckThenBatch(page);
  await expectCheckedHere(page);
  await expect(page.getByText(/SafeSend’s server didn’t answer/)).toBeVisible();
  await axe(page);
  await auditLogSaysItFailed(page, /connection/i);
  await axe(page);
});

test('a judge with no passcode can check the sample batch, with no network at all', async ({
  page,
  context,
}) => {
  await page.goto('/');
  await blockOutside(context);
  await context.route('**/api/**', (route) => route.abort('internetdisconnected'));
  await pasteCheckThenBatch(page);
  await expectCheckedHere(page);
  await expect(page.getByText('Checked in your browser', { exact: true })).toBeVisible();
});

test('stage path when the server hangs: says it is slow, then gives up', async ({
  page,
  context,
}) => {
  test.setTimeout(90_000);
  await typePasscode(page);
  await blockOutside(context);
  // Never answered: the page has to give up on its own.
  await context.route('**/api/**', () => undefined);

  await pasteCheckThenBatch(page);
  await expect(page.getByText(/Still waiting for SafeSend’s server/).first()).toBeVisible({
    timeout: 10_000,
  });
  await expectCheckedHere(page);
  await auditLogSaysItFailed(page, /didn’t answer|taking too long|slow/i);
});

test('stage path when the database is down: the server’s own message, then Try again', async ({
  page,
  context,
}) => {
  const body = { error: 'SafeSend’s database didn’t answer. Try again in a moment.' };
  await context.route('**/api/payee/**', (route) => route.fulfill({ status: 503, json: body }));
  await page.goto('/business/audit');
  const alert = page.getByRole('alert').filter({ hasText: 'The audit log didn’t load' });
  await expect(alert).toContainText('database didn’t answer');
  await context.unroute('**/api/payee/**');
  await page.getByRole('button', { name: /Refresh|Try again/ }).click();
  await expect(alert).toHaveCount(0);
});

test.describe('saved on this device', () => {
  test.use({ serviceWorkers: 'allow' });

  test('the whole stage path loads with the network off', async ({ page, context }) => {
    test.setTimeout(120_000);
    await page.goto('/business/present');
    await page.getByRole('button', { name: 'Save the stage pages' }).click();
    await expect(page.getByText(/^Saved on this device/)).toBeVisible({ timeout: 60_000 });

    await context.setOffline(true);
    await page.goto('/');
    await pasteCheckThenBatch(page);
    await expectCheckedHere(page);
    await auditLogSaysItFailed(page, /connection/i);
    // A reload on stage isn't a blank screen either.
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: 'Audit log' })).toBeVisible();

    await context.setOffline(false);
    await page.goto('/business/present');
    await page.getByRole('button', { name: 'Remove from this device' }).click();
    await expect(page.getByText('Not saved on this device yet.')).toBeVisible();
  });
});
