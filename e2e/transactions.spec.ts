import { test, expect } from '@playwright/test';
import { loginAs, OPS_ADMIN } from './helpers';

async function openTransactions(page: import('@playwright/test').Page) {
  await loginAs(page, OPS_ADMIN);
  await page.getByRole('link', { name: 'Transactions', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Transactions' })).toBeVisible();
}

test('Wallet tab lists ledger entries and filters by type and customer', async ({ page }) => {
  await openTransactions(page);
  const table = page.getByRole('table', { name: 'Wallet entries' });
  await expect(table).toBeVisible();
  await expect(table).toContainText('Order payment');

  await page.getByRole('combobox', { name: 'Type' }).click();
  await page.getByRole('option', { name: 'Recharge' }).click();
  await expect(table.getByRole('row')).toHaveCount(5); // header + 4 recharges
  await expect(table.getByRole('row', { name: /Priya Sharma/ })).toContainText('+₹2,000.00');

  await page.getByLabel('Customer mobile').fill('9822011223'); // Rohan Enterprises
  await expect(table.getByRole('row')).toHaveCount(2);
  await expect(table).toContainText('Rohan Enterprises');
});

test('Payments tab lists payments and opens one', async ({ page }) => {
  await openTransactions(page);
  await page.getByRole('tab', { name: 'Payments' }).click();
  await expect(page).toHaveURL(/tab=payments/);

  const table = page.getByRole('table', { name: 'Payments' });
  await expect(table.getByRole('row')).toHaveCount(7);

  await page.getByRole('combobox', { name: 'Status' }).click();
  await page.getByRole('option', { name: 'Failed' }).click();
  await expect(table.getByRole('row')).toHaveCount(2);
  await table.getByRole('button', { name: 'pay_0005' }).click();

  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('BAD_REQUEST_ERROR: Payment declined by the bank')).toBeVisible();
  await expect(dialog.getByText('Ananya Iyer')).toBeVisible();
  await expect(dialog.getByText('WEBHOOK')).toBeVisible();
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(dialog).toBeHidden();
});
