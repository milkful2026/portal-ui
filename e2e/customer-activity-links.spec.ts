import { test, expect } from '@playwright/test';
import { loginAs, OPS_ADMIN } from './helpers';

async function openPriya(page: import('@playwright/test').Page) {
  await loginAs(page, OPS_ADMIN);
  await page.getByRole('link', { name: 'Customers', exact: true }).click();
  await page.getByRole('link', { name: 'Priya Sharma' }).first().click();
  await expect(page.getByRole('heading', { name: 'Priya Sharma' })).toBeVisible();
}

test("A customer's page links to their orders, wallet entries and payments", async ({ page }) => {
  await openPriya(page);
  await page.getByRole('link', { name: 'Orders' }).last().click();
  await expect(page.getByRole('heading', { name: 'Orders' })).toBeVisible();
  await expect(page.getByLabel('Customer mobile')).toHaveValue('9876543210');
  await expect(page.getByText('1–8 of 8')).toBeVisible();

  await page.goBack();
  await page.getByRole('link', { name: 'Wallet' }).click();
  const wallet = page.getByRole('table', { name: 'Wallet entries' });
  await expect(wallet).toBeVisible();
  await expect(wallet.getByRole('row').filter({ hasNotText: 'Priya Sharma' })).toHaveCount(1); // the header

  await page.goBack();
  await page.getByRole('link', { name: 'Payments' }).click();
  await expect(page.getByRole('tab', { name: 'Payments' })).toHaveAttribute('aria-selected', 'true');
  const payments = page.getByRole('table', { name: 'Payments' });
  await expect(payments.getByRole('row')).toHaveCount(3); // header + Priya's two payments
});
