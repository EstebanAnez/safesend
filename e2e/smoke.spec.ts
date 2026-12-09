import AxeBuilder from '@axe-core/playwright';
import { expect, openMenuOnPhone, test } from './fixtures';

test('home renders the product claim and passes axe', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByText(/testnet/i).first()).toBeVisible();
  // The hero rows fade in; contrast is measured once they're there.
  await expect(page.getByRole('listitem').filter({ hasText: 'Textiles Sucre SRL' })).toHaveCSS(
    'opacity',
    '1',
  );

  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze();
  expect(results.violations).toEqual([]);
});

test('home: main actions, numbers with their source, demo clip, author and code links', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page).toHaveTitle('SafeSend: Confirmation of Payee for stablecoin payouts');
  await expect(page.getByText('Testnet prototype. No real money.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Verify a payee' })).toHaveAttribute(
    'href',
    '/business',
  );
  await expect(page.getByRole('link', { name: 'Try the payout check' })).toHaveAttribute(
    'href',
    '/business/payouts',
  );
  await expect(page.getByRole('link', { name: 'Try the consumer demo' })).toHaveAttribute(
    'href',
    '/demo',
  );
  await expect(
    page.getByRole('link', { name: /stolen through lookalike addresses/ }),
  ).toHaveAttribute('href', 'https://arxiv.org/abs/2501.16681');
  await expect(page.getByRole('link', { name: 'Esteban Anez' })).toHaveAttribute(
    'href',
    'https://www.linkedin.com/in/esteban-anez',
  );
  await expect(page.getByRole('link', { name: 'View the code on GitHub' })).toHaveAttribute(
    'href',
    'https://github.com/EstebanAnez/safesend',
  );
  // The clip can always be paused (WCAG 2.2.2).
  await expect(page.locator('video')).toHaveAttribute('controls', '');
});

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });
  test('the home clip does not autoplay', async ({ page }) => {
    await page.goto('/');
    await page.waitForTimeout(800);
    expect(await page.locator('video').evaluate((v: HTMLVideoElement) => v.paused)).toBe(true);
  });
});

test('color scheme toggle is keyboard reachable and labelled', async ({ page }) => {
  await page.goto('/');
  await openMenuOnPhone(page);
  const toggle = page.getByRole('button', { name: /switch to (dark|light) mode/i });
  await toggle.focus();
  await expect(toggle).toBeFocused();
  const before = await toggle.getAttribute('aria-label');
  await page.keyboard.press('Enter');
  await expect(toggle).not.toHaveAttribute('aria-label', before ?? '');
});
