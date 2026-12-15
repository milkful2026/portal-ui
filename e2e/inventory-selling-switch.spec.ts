import { test, expect } from '@playwright/test';
import { loginAs, OPS_ADMIN } from './helpers';

// Selling switch: off makes a stocked product show as out of stock with
// available 0 (quantities kept); on restores it.
test('Ops admin turns selling off and back on for a product', async ({ page }) => {
  await loginAs(page, OPS_ADMIN);
  await page.getByRole('link', { name: 'Inventory', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Inventory' })).toBeVisible();

  const row = page.getByRole('row', { name: /^product-1\b/ });
  const toggle = row.getByRole('switch', { name: 'Selling for product-1' });
  await expect(toggle).toBeChecked();
  await expect(row.getByText('In Stock')).toBeVisible();

  // Off asks for confirmation first.
  await toggle.click();
  const dialog = page.getByRole('dialog', { name: 'Turn off selling?' });
  await dialog.getByLabel('Reason (optional)').fill('Quality check');
  await dialog.getByRole('button', { name: 'Turn off' }).click();

  await expect(page.getByText('Selling turned off for product-1. Customers now see it as out of stock.')).toBeVisible();
  await expect(toggle).not.toBeChecked();
  await expect(row.getByText('Out of Stock')).toBeVisible();
  await expect(row.getByRole('cell', { name: '500', exact: true })).toBeVisible(); // On Hand unchanged
  await expect(row.getByRole('cell', { name: '0', exact: true })).toBeVisible(); // Available 0

  // The detail page explains why, and the switch there turns it back on.
  await row.getByRole('link', { name: 'product-1' }).click();
  await expect(page.getByText(/Selling is off\. Customers see this product as out of stock/)).toBeVisible();
  await expect(page.getByText('Selling turned off: Quality check')).toBeVisible(); // audit trail
  await page.getByRole('switch', { name: 'Selling for product-1' }).click();
  await expect(page.getByText('Selling turned on for product-1.')).toBeVisible();
  await expect(page.getByText('In Stock')).toBeVisible();
  await expect(page.getByText(/Selling is off/)).toHaveCount(0);
});
