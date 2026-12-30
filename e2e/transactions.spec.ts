import { test, expect } from '@playwright/test';
import { loginAs, OPS_ADMIN } from './helpers';

/** Not just sorted: also has distinct values, so an unsorted page can't pass by accident. */
function isSorted(values: number[], dir: 'asc' | 'desc'): boolean {
  const sorted = [...values].sort((a, b) => (dir === 'asc' ? a - b : b - a));
  return values.length > 1 && new Set(values).size > 1 && values.every((v, i) => v === sorted[i]);
}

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

test('Wallet tab links an order payment to its order', async ({ page }) => {
  await openTransactions(page);
  const table = page.getByRole('table', { name: 'Wallet entries' });
  const row = table.getByRole('row').filter({ hasText: 'Order payment' }).first();
  const link = row.getByRole('link', { name: /^ord_/ });
  const orderId = (await link.textContent())!.trim();
  await link.click();
  await expect(page).toHaveURL(new RegExp(`/orders/${orderId}$`));
  await expect(page.getByText(orderId).first()).toBeVisible();
});

test('Wallet tab sorts by a column header, newest first by default', async ({ page }) => {
  await openTransactions(page);
  const table = page.getByRole('table', { name: 'Wallet entries' });
  const dateHeader = table.getByRole('columnheader', { name: 'Date' });
  await expect(dateHeader).toHaveAttribute('aria-sort', 'descending');

  const amounts = async () =>
    (await table.locator('tbody tr td:nth-child(6)').allTextContents()).map((t) =>
      Number(t.replace(/[^\d.-]/g, '')),
    );

  await table.getByRole('button', { name: 'Amount' }).click();
  await expect(page).toHaveURL(/sort=amountPaise&dir=desc/);
  await expect(table.getByRole('columnheader', { name: 'Amount' })).toHaveAttribute('aria-sort', 'descending');
  // The rows change once the new page arrives, after the header does: wait for them.
  await expect.poll(async () => isSorted(await amounts(), 'desc')).toBe(true);

  await table.getByRole('button', { name: 'Amount' }).click();
  await expect(page).toHaveURL(/dir=asc/);
  await expect(table.getByRole('columnheader', { name: 'Amount' })).toHaveAttribute('aria-sort', 'ascending');
  await expect.poll(async () => isSorted(await amounts(), 'asc')).toBe(true);
});

test('Recharge tab sorts by a column header, newest first by default', async ({ page }) => {
  await openTransactions(page);
  await page.getByRole('tab', { name: 'Recharge' }).click();
  const table = page.getByRole('table', { name: 'Recharge' });
  await expect(table.getByRole('columnheader', { name: 'Created' })).toHaveAttribute('aria-sort', 'descending');

  const amounts = async () =>
    (await table.locator('tbody tr td:nth-child(5)').allTextContents()).map((t) => Number(t.replace(/[^\d.-]/g, '')));

  await table.getByRole('button', { name: 'Amount' }).click();
  await expect(page).toHaveURL(/tab=payments.*sort=amountPaise&dir=desc/);
  await expect(table.getByRole('columnheader', { name: 'Amount' })).toHaveAttribute('aria-sort', 'descending');
  // The rows change once the new page arrives, after the header does: wait for them.
  await expect.poll(async () => isSorted(await amounts(), 'desc')).toBe(true);

  await table.getByRole('button', { name: 'Amount' }).click();
  await expect(table.getByRole('columnheader', { name: 'Amount' })).toHaveAttribute('aria-sort', 'ascending');
  await expect.poll(async () => isSorted(await amounts(), 'asc')).toBe(true);
});

test('Recharge tab lists payments and opens one', async ({ page }) => {
  await openTransactions(page);
  await page.getByRole('tab', { name: 'Recharge' }).click();
  await expect(page).toHaveURL(/tab=payments/);

  const table = page.getByRole('table', { name: 'Recharge' });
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
