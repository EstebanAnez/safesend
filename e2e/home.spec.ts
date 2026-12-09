import { DEMO_ATTACK, verifiedAddress } from '../src/fixtures/payeeDemo';
import { expect, test } from './fixtures';
import { axe } from './payeeHelpers';

test('home: paste a lookalike, then switch to the verified address', async ({ page }) => {
  await page.goto('/');
  const check = page.getByRole('region', { name: 'Paste any address' });
  await check.getByLabel('Wallet address').fill(DEMO_ATTACK.textilesLookalike);
  await check.getByRole('button', { name: 'Check address' }).click();

  const live = check.locator('[aria-live="polite"]');
  await expect(live).toContainText('Do not send');
  await expect(live).toContainText('looks like one you trust');
  await expect(
    check.getByRole('group', { name: 'Address comparison: You entered versus Textiles Sucre SRL' }),
  ).toBeVisible();
  // The hero rows fade in; contrast is measured once they're there.
  await expect(page.getByRole('listitem').filter({ hasText: '1,200 USDC' })).toHaveCSS(
    'opacity',
    '1',
  );
  await axe(page);
  // Nothing on the page is cut off or scrolls sideways.
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );

  await check
    .getByRole('button', { name: 'Use Textiles Sucre SRL’s verified address instead' })
    .click();
  await expect(live).toContainText('Verified payee');
  await expect(live).toBeFocused();
  // Seeded demo payees never claim a signature (D43).
  await expect(live).toContainText('not signed by the owner');
  await expect(check.getByLabel('Wallet address')).toHaveValue(verifiedAddress('textiles-sucre'));
  await axe(page);
});

test('home: the paste check works with the keyboard alone', async ({ page }) => {
  await page.goto('/');
  const check = page.getByRole('region', { name: 'Paste any address' });
  const input = check.getByLabel('Wallet address');
  const live = check.locator('[aria-live="polite"]');

  await input.focus();
  await page.keyboard.press('Enter');
  await expect(check.getByText('Paste an address, or try one of the examples.')).toBeVisible();

  await page.keyboard.type('0x123');
  await page.keyboard.press('Enter');
  await expect(live).toContainText('Do not send');

  await check.getByRole('button', { name: 'An unknown address' }).focus();
  await page.keyboard.press('Enter');
  await expect(live).toContainText('Needs approval');
  await expect(live).toContainText('No payee has verified this address');

  // Editing the address clears a result that no longer applies.
  await input.focus();
  await page.keyboard.type('0');
  await expect(live).toBeEmpty();
});

test('header: the main links mark the current page', async ({ page, isMobile }) => {
  await page.goto('/business/audit');
  if (isMobile) {
    const menu = page.getByRole('button', { name: 'Menu' });
    await expect(page.getByRole('navigation', { name: 'Main' })).toHaveCount(0);
    await menu.focus();
    await page.keyboard.press('Enter');
    await expect(menu).toHaveAttribute('aria-expanded', 'true');
    // Focus moves into the menu, stays there, and Escape gives it back.
    await expect(page.getByRole('link', { name: 'Payouts' })).toBeFocused();
    await axe(page);
    for (let i = 0; i < 7; i++) {
      await page.keyboard.press('Tab');
      expect(
        await page.evaluate(() => Boolean(document.activeElement?.closest('[role="dialog"]'))),
      ).toBe(true);
    }
  }
  const nav = page.getByRole('navigation', { name: 'Main' });
  await expect(nav.getByRole('link')).toHaveText([
    'Payouts',
    'Payees',
    'Audit',
    'Risk dashboard',
    'Demo',
  ]);
  await expect(nav.getByRole('link', { name: 'Audit' })).toHaveAttribute('aria-current', 'page');
  await expect(nav.locator('[aria-current]')).toHaveCount(1);
  if (isMobile) {
    await page.keyboard.press('Escape');
    await expect(nav).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Menu' })).toBeFocused();
    await expect(page.getByRole('button', { name: 'Menu' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
  }
});

test('header: a vendor’s page has no payer links', async ({ page }) => {
  await page.goto('/business/verify/not-a-real-token');
  await expect(page.getByRole('navigation', { name: 'Main' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Menu' })).toHaveCount(0);
});

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });
  test('the hero rows are all there at once', async ({ page }) => {
    await page.goto('/');
    await page.waitForTimeout(150); // well before the first row's 300 ms delay
    for (const name of ['Daniela Quispe', 'Café Yungas', 'Textiles Sucre SRL'])
      await expect(page.getByRole('listitem').filter({ hasText: name })).toHaveCSS('opacity', '1', {
        timeout: 100,
      });
  });
});
