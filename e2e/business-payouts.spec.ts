import { E2E_ADMIN_KEY } from '../playwright.config';
import { DEMO_ATTACK, DEMO_ORG, verifiedAddress } from '../src/fixtures/payeeDemo';
import { expect, openMenuOnPhone, test } from './fixtures';
import { axe } from './payeeHelpers';

test('payout check: the sample batch gets allow, hold and block, with recovery and a logged release', async ({
  page,
}) => {
  await page.goto('/business/payouts');
  await expect(page.getByRole('heading', { level: 1, name: 'Payout check' })).toBeVisible();
  await openMenuOnPhone(page);
  await expect(page.getByRole('link', { name: 'Payouts' })).toHaveAttribute('aria-current', 'page');
  await page.keyboard.press('Escape');
  await page.getByLabel('Presenter passcode').fill(E2E_ADMIN_KEY);
  await page.getByRole('button', { name: 'Load the sample batch' }).click();
  await page.getByRole('button', { name: 'Check 8 rows' }).click();

  const summary = page.getByRole('status').filter({ hasText: 'Allowed total' });
  await expect(summary.getByText('3 Verified payee')).toBeVisible();
  await expect(summary.getByText('4 Needs approval')).toBeVisible();
  await expect(summary.getByText('1 Do not send')).toBeVisible();

  // Paying (D31): only the allowed rows, only from the payer wallet. Nothing is
  // connected or sent in e2e; the wallet SDK loads only now.
  const pay = page.getByRole('region', { name: 'Pay the allowed rows' });
  await expect(pay.getByRole('button', { name: 'Connect the payer wallet' })).toBeVisible();
  await expect(pay.getByRole('button', { name: /^Pay 3 rows/ })).toBeDisabled();
  await axe(page);

  // The lookalike row: the comparison, and one click to the verified address instead.
  const rows = page.getByRole('list', { name: 'Payout rows' }).getByRole('listitem');
  const blocked = rows.filter({ hasText: 'address from email of Dec 6' });
  await expect(blocked.getByText('Do not send', { exact: true })).toBeVisible();
  // Open without a click: a block always shows why.
  await expect(blocked.getByText('Same start and end. Different middle.')).toBeVisible();
  await expect(blocked.getByText('A block can’t be released.')).toBeVisible();
  await axe(page);
  await blocked.getByRole('button', { name: 'Send to Textiles Sucre SRL instead' }).click();
  await expect(blocked.getByText('Verified payee', { exact: true })).toBeVisible();

  // The unusual amount: only an approver's note releases it.
  const urgent = rows.filter({ hasText: 'URGENT prepayment' });
  await expect(urgent.getByText('Needs approval', { exact: true })).toBeVisible();
  await urgent.getByRole('button', { name: /Show reasons for Café Yungas, 5.95 USDC/ }).click();
  await urgent.getByLabel(/Approved by/).fill('Carla');
  await urgent.getByLabel('Why this amount is expected').fill('ok');
  await urgent.getByRole('button', { name: 'Release with this note' }).click();
  await expect(urgent.getByRole('alert')).toContainText('at least 10 characters');
  await urgent
    .getByLabel('Why this amount is expected')
    .fill('Annual prepayment, PO 2291 signed by the CFO');
  await urgent.getByRole('button', { name: 'Release with this note' }).click();

  // Scaled to the payer's balance (D42), this row is under 1,000 USDC: one approver releases it.
  await expect(urgent.getByText('Verified payee', { exact: true })).toBeVisible();

  // The emailed "new wallet" stays held: there is nothing to release.
  const emailed = rows.filter({ hasText: 'We updated our wallet' });
  await expect(emailed.getByText('Needs approval', { exact: true })).toBeVisible();
  await emailed.getByRole('button', { name: /Show reasons for Café Yungas, 0.64 USDC/ }).click();
  await expect(emailed.getByText("An email can't change this.", { exact: false })).toBeVisible();
  await expect(emailed.getByRole('button', { name: 'Release with this note' })).toHaveCount(0);

  // The recovered row and the released amount join the rows to pay; holds never do.
  await expect(pay.getByRole('button', { name: /^Pay 5 rows/ })).toBeVisible();
});

test('two-person release: from 1,000 USDC a second, different approver is needed (D37)', async ({
  page,
}) => {
  await page.goto('/business/payouts');
  await page.getByLabel('Presenter passcode').fill(E2E_ADMIN_KEY);
  // A full-size row, added by hand: the sample batch is scaled below the threshold (D42).
  await page.getByRole('textbox', { name: 'Payee name' }).fill('Café Yungas');
  await page
    .getByRole('textbox', { name: 'Address', exact: true })
    .fill(verifiedAddress('cafe-yungas'));
  await page.getByRole('textbox', { name: 'Amount', exact: true }).fill('2400');
  await page.getByLabel('Memo (optional)').fill('Annual prepayment');
  await page.getByRole('button', { name: 'Add row' }).click();
  await page.getByRole('button', { name: /^Check 1 rows?$/ }).click();

  const urgent = page
    .getByRole('list', { name: 'Payout rows' })
    .getByRole('listitem')
    .filter({ hasText: 'Annual prepayment' });
  await expect(urgent.getByText('Needs approval', { exact: true })).toBeVisible();
  await urgent.getByRole('button', { name: /Show reasons for Café Yungas, 2,400 USDC/ }).click();
  await urgent.getByLabel(/Approved by/).fill('Carla');
  await urgent
    .getByLabel('Why this amount is expected')
    .fill('Annual prepayment, PO 2291 signed by the CFO');
  await urgent.getByRole('button', { name: 'Release with this note' }).click();

  await expect(urgent.getByText('Needs approval', { exact: true })).toBeVisible();
  await expect(
    urgent.getByText('Approved by Carla, needs a second approver').first(),
  ).toBeVisible();
  await urgent.getByLabel(/Second approver/).fill('carla');
  await urgent.getByRole('button', { name: 'Approve as second approver' }).click();
  await expect(urgent.getByRole('alert')).toContainText('someone other than Carla');
  await axe(page);
  await urgent.getByLabel(/Second approver/).fill('Mateo');
  await urgent.getByRole('button', { name: 'Approve as second approver' }).click();
  await expect(urgent.getByText('Verified payee', { exact: true })).toBeVisible();
});

test('payout check: a CSV with bad rows lists each problem by line', async ({ page }) => {
  await page.goto('/business/payouts');
  await page.getByLabel(/Upload a CSV/).setInputFiles({
    name: 'batch.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(`name,address,amount\nTextiles Sucre SRL,0x123,abc\n,0x1,5\n`),
  });
  const alert = page.getByRole('alert').filter({ hasText: 'could not be read' });
  await expect(alert).toContainText('Line 2: Textiles Sucre SRL: Use numbers only');
  await expect(alert).toContainText('Line 3: Missing the payee name.');
});

test('API: the documented request gets the documented answer', async ({ page }) => {
  const res = await page.request.post('/api/v1/check', {
    data: {
      orgId: DEMO_ORG.id,
      name: 'Textiles Sucre SRL',
      address: DEMO_ATTACK.textilesLookalike,
      amount: '1200',
    },
  });
  expect(res.status()).toBe(200);
  const body = (await res.json()) as {
    decision: string;
    reasons: { code: string; title: string }[];
  };
  expect(body.decision).toBe('BLOCK');
  expect(body.reasons[0]?.title).toBe(
    'This address looks like Textiles Sucre SRL, but it is not theirs',
  );

  expect(
    (
      await page.request.post('/api/v1/check', {
        data: { orgId: 'nope', name: 'x', address: '0x', amount: '1' },
      })
    ).status(),
  ).toBe(404);
  expect(
    (
      await page.request.post('/api/v1/check', {
        data: { orgId: DEMO_ORG.id, name: 'x', address: '0x' },
      })
    ).status(),
  ).toBe(400);
  // The public API never accepts a release.
  const released = await page.request.post('/api/v1/check', {
    data: {
      orgId: DEMO_ORG.id,
      name: 'Café Yungas',
      address: DEMO_ATTACK.cafeEmailedWallet,
      amount: '260',
      amountRelease: { by: 'Mallory', why: 'please let it through' },
    },
  });
  expect(((await released.json()) as { decision: string }).decision).toBe('HOLD');

  await page.goto('/business/api');
  await expect(page.getByRole('heading', { level: 1, name: /API: check a payout/ })).toBeVisible();
  await axe(page);
});

test('audit log: decisions are listed with the engine version and export as CSV', async ({
  page,
}) => {
  // Make sure there is at least one decision to show.
  await page.request.post('/api/v1/check', {
    data: {
      orgId: DEMO_ORG.id,
      name: 'Textiles Sucre SRL',
      address: DEMO_ATTACK.textilesLookalike,
      amount: '1200',
    },
  });
  await page.goto('/business/audit');
  const list = page.getByRole('list', { name: 'Audit events, newest first' });
  await expect(list.getByText('Payout decision').first()).toBeVisible();
  await expect(list.getByText(/safesend-engine\//).first()).toBeVisible();
  await axe(page);

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export CSV' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^safesend-audit-\d{4}-\d{2}-\d{2}\.csv$/);
  const text = await (
    await file.createReadStream()
  )
    .toArray()
    .then((c) => Buffer.concat(c).toString('utf8'));
  expect(text.split('\r\n')[0]).toBe('time_utc,kind,payee_id,summary,data,engine_version,event_id');
});
