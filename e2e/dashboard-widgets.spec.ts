import { test, expect } from '@playwright/test';
import { loginAs, FINANCE_ADMIN, OPS_ADMIN } from './helpers';

test('Dashboard shows a widget for each page the admin can open', async ({ page }) => {
  // Ops: customer_accounts, inventory, catalog, orders, transactions.
  await loginAs(page, OPS_ADMIN);

  for (const name of ["Today's deliveries", 'Payments', 'Stock alerts', 'Customers']) {
    await expect(page.getByRole('region', { name })).toBeVisible();
  }

  // Seeded mock customers: some are suspended, so the count is not zero.
  const customers = page.getByRole('region', { name: 'Customers' });
  await expect(customers.getByText(/active, of \d+ accounts/)).toBeVisible();

  // Seeded inventory has an out-of-stock product (product-2). The chart
  // has a table view with the same figures as links.
  const stock = page.getByRole('region', { name: 'Stock alerts' });
  await expect(stock.getByText('1 out of stock')).toBeVisible();
  // Products are named from the catalog, not shown by id.
  await expect(stock.getByText('Buffalo Milk 500ml')).toBeVisible();
  await expect(stock.getByText('Toned Milk 500ml')).toBeVisible();
  await expect(stock.getByText('product-2')).toHaveCount(0);
  await stock.getByRole('button', { name: 'Show Stock alerts as table' }).click();
  await expect(stock.getByText('Buffalo Milk 500ml')).toBeVisible();
  await expect(stock.getByRole('link', { name: 'Out of stock' })).toBeVisible();
  await stock.getByRole('link', { name: 'Out of stock' }).click();
  await expect(page).toHaveURL(/\/inventory\/product-2$/);
});

test('Clicking a bar in the stock chart opens that product', async ({ page }) => {
  await loginAs(page, OPS_ADMIN);
  const stock = page.getByRole('region', { name: 'Stock alerts' });
  // The last bar drawn is a low-stock level bar, which is never zero-length.
  await stock.locator('.MuiBarChart-element').last().click();
  await expect(page).toHaveURL(/\/inventory\/product-\d+$/);
});

test('Order counts open the Orders list filtered to that status and today', async ({ page }) => {
  await loginAs(page, OPS_ADMIN);
  const orders = page.getByRole('region', { name: "Today's deliveries" });
  await orders.getByRole('link', { name: "View today's orders" }).click();
  await expect(page).toHaveURL(/\/orders\?from=\d{4}-\d{2}-\d{2}&to=\d{4}-\d{2}-\d{2}$/);
});

test('An admin whose role grants no pages sees no widgets', async ({ page }) => {
  // Finance: no pages in the seeded roles.
  await loginAs(page, FINANCE_ADMIN);
  await expect(page.getByText('Nothing to show here for your role yet.')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Payments' })).toHaveCount(0);
});

test('Clicking a donut slice opens Customers filtered to that status', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await loginAs(page, OPS_ADMIN);
  const customers = page.getByRole('region', { name: 'Customers' });
  // Slices follow the status order: Active, Suspended, Deactivated.
  await customers.locator('.MuiPieChart-arc').nth(1).click();
  await expect(page).toHaveURL(/\/customer-accounts\?status=Suspended$/);

  const table = page.getByRole('table', { name: 'Customers' });
  await expect(table.getByText('Ananya Iyer')).toBeVisible();
  await expect(table.getByText('Karthik Traders')).toBeVisible();
  await expect(table.getByText('Priya Sharma')).toHaveCount(0);
  await expect(table.getByText('Meera Nair')).toHaveCount(0);
});

test('The Customers status filter is kept in the URL', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await loginAs(page, OPS_ADMIN);
  await page.goto('/customer-accounts?status=Deactivated');
  const table = page.getByRole('table', { name: 'Customers' });
  await expect(table.getByText('Meera Nair')).toBeVisible();
  await expect(table.getByText('Priya Sharma')).toHaveCount(0);
});
