import { expect, test } from './fixtures';
import type { Page } from './fixtures';

/** Judges scan a QR code: nothing may overflow, and every control must be easy to tap. */
async function fitsAndTaps(page: Page) {
  const problems = await page.evaluate(() => {
    const found: string[] = [];
    if (document.documentElement.scrollWidth > window.innerWidth) found.push('scrolls sideways');
    for (const el of document.querySelectorAll('a, button, input')) {
      const { width, height } = el.getBoundingClientRect();
      if (width === 0 || height === 0) continue;
      if (Math.round(width) < 44 || Math.round(height) < 44)
        found.push(
          `${el.getAttribute('aria-label') ?? el.textContent ?? el.tagName}: ${Math.round(width)}x${Math.round(height)}`,
        );
    }
    return found;
  });
  expect(problems).toEqual([]);
}

for (const [name, width, height] of [
  ['Pixel 7', 412, 839],
  ['iPhone 15', 393, 659],
  ['iPhone SE', 375, 667],
] as const) {
  test(`the stage path fits a ${name}, with targets of at least 44 px`, async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, 'phones only');
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await fitsAndTaps(page);
    await page.getByRole('button', { name: 'A lookalike' }).click();
    await expect(page.getByText('Same start and end. Different middle.')).toBeVisible();
    await fitsAndTaps(page);

    await page.goto('/business/payouts');
    await page.getByRole('button', { name: 'Load the sample batch' }).click();
    // The rows land below the form, so the page brings them into view.
    await expect(page.getByRole('button', { name: 'Check 8 rows' })).toBeInViewport();
    await page.getByRole('button', { name: 'Check 8 rows' }).click();
    await expect(page.getByText('1 Do not send', { exact: true })).toBeVisible();
    await fitsAndTaps(page);

    await page.goto('/business/audit');
    await expect(page.getByRole('heading', { level: 1, name: 'Audit log' })).toBeVisible();
    await fitsAndTaps(page);
  });
}
