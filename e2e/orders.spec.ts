import { test, expect } from '@playwright/test';
import { loginAs, OPS_ADMIN, FINANCE_ADMIN } from './helpers';

async function openOrders(page: import('@playwright/test').Page) {
  await loginAs(page, OPS_ADMIN);
  await page.getByRole('link', { name: 'Orders', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Orders' })).toBeVisible();
}

test('Lists orders newest first with customer names, and pages through them', async ({ page }) => {
  await openOrders(page);

  const rows = page.getByRole('table', { name: 'Orders' }).getByRole('row');
  await expect(rows).toHaveCount(21); // header + 20 per page
  await expect(rows.nth(1)).toContainText('ord_0026');
  await expect(page.getByText('1–20 of 26')).toBeVisible();

  await page.getByRole('button', { name: 'Go to next page' }).click();
  await expect(page.getByText('21–26 of 26')).toBeVisible();
  await expect(page.getByRole('row', { name: /ord_0001/ })).toContainText('Priya Sharma');
  await expect(page.getByRole('row', { name: /ord_0001/ })).toContainText('+91-98765-43210');
});

test('Filters by status, order ID and customer mobile', async ({ page }) => {
  await openOrders(page);

  await page.getByRole('combobox', { name: 'Status' }).click();
  await page.getByRole('option', { name: 'Needs attention' }).click();
  const table = page.getByRole('table', { name: 'Orders' });
  await expect(table.getByRole('row')).toHaveCount(2);
  await expect(table).toContainText('ord_0005');

  await page.getByRole('button', { name: 'Clear filters' }).click();
  await page.getByLabel('Order ID').fill('0002');
  await expect(table.getByRole('row')).toHaveCount(2);
  await expect(table).toContainText('Rohan Enterprises');

  await page.getByRole('button', { name: 'Clear filters' }).click();
  await page.getByLabel('Customer mobile').fill('98765 43210'); // Priya Sharma
  await expect(page.getByText('1–8 of 8')).toBeVisible();
  await expect(table.getByRole('row').filter({ hasNotText: 'Priya Sharma' })).toHaveCount(1); // the header

  await page.getByLabel('Customer mobile').fill('9000000000');
  await expect(page.getByText('No customer has this mobile number.')).toBeVisible();
  await expect(table).toHaveCount(0);
});

test('Cancels a confirmed order with a reason; it is refunded and can no longer be cancelled', async ({ page }) => {
  await openOrders(page);
  await page.getByLabel('Order ID').fill('ord_0001');
  await page.getByRole('link', { name: 'ord_0001' }).click();

  await expect(page.getByRole('heading', { name: 'Order ord_0001' })).toBeVisible();
  await expect(page.getByText('Cow Milk (1L Bottle)')).toBeVisible();
  await page.getByRole('button', { name: 'Cancel order' }).click();

  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Cancel order' }).click();
  await expect(dialog.getByText('Enter a reason for cancelling.')).toBeVisible();

  await dialog.getByLabel('Reason').fill('Route closed for road works');
  await dialog.getByRole('button', { name: 'Cancel order' }).click();

  await expect(dialog).toBeHidden();
  await expect(page.getByText('Order cancelled.')).toBeVisible();
  await expect(page.getByText('Cancelled', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('Route closed for road works')).toBeVisible();
  await expect(page.getByText('Refunded to wallet')).toBeVisible();
  await expect(page.getByText('Vikram Shah', { exact: true })).toBeVisible(); // the signed-in Ops admin
  await expect(page.getByRole('button', { name: 'Cancel order' })).toHaveCount(0);

  // The refund shows on the customer's wallet.
  await page.getByRole('link', { name: 'Transactions', exact: true }).click();
  await expect(page.getByRole('row', { name: /refund:ord_0001/ })).toContainText('Refund');
});

test('A past delivery cannot be cancelled', async ({ page }) => {
  await openOrders(page);
  await page.getByRole('link', { name: 'ord_0010' }).click();
  await expect(page.getByRole('heading', { name: 'Order ord_0010' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cancel order' })).toHaveCount(0);
});

test('Back from an order returns to the filtered list', async ({ page }) => {
  await openOrders(page);
  await page.getByRole('combobox', { name: 'Status' }).click();
  await page.getByRole('option', { name: 'Confirmed' }).click();
  await page.getByLabel('Order ID').fill('0002');
  await page.getByRole('link', { name: 'ord_0002' }).click();
  await expect(page.getByRole('heading', { name: 'Order ord_0002' })).toBeVisible();
  await page.getByRole('link', { name: 'Back to Orders' }).click();
  await expect(page.getByRole('combobox', { name: 'Status' })).toHaveText('Confirmed');
  await expect(page.getByLabel('Order ID')).toHaveValue('0002');
});

test('An admin without the Orders page sees neither the nav entry nor the page', async ({ page }) => {
  await loginAs(page, FINANCE_ADMIN);
  await expect(page.getByRole('link', { name: 'Orders' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Transactions' })).toHaveCount(0);
  await page.goto('/orders');
  await expect(page.getByRole('heading', { name: '403 — Permission denied' })).toBeVisible();
  await page.goto('/transactions');
  await expect(page.getByRole('heading', { name: '403 — Permission denied' })).toBeVisible();
});

test('A link to a page past the end goes back to page 1', async ({ page }) => {
  await loginAs(page, OPS_ADMIN);
  await page.goto('/orders?status=NEEDS_ATTENTION&page=4');
  await expect(page.getByRole('table', { name: 'Orders' })).toContainText('ord_0005');
  await expect(page.getByText('1–1 of 1')).toBeVisible();
  await expect(page).not.toHaveURL(/page=4/);
});

for (const width of [1280, 1024]) {
  test(`At ${width}px wide the Orders table fits the window with no sideways scrolling`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await openOrders(page);
    const table = page.getByRole('table', { name: 'Orders' });
    await expect(table.getByRole('row')).toHaveCount(21);

    // Real order IDs are ord_ + 32 hex characters, much longer than the mock
    // ones; give the first row one so its wrapping is part of the layout check.
    await table.getByRole('link', { name: 'ord_0026' }).evaluate((el) => {
      el.textContent = 'ord_672331b1e3265600aaa126377bbafcaf';
    });

    const overflow = await page.evaluate(() => {
      const t = document.querySelector('table[aria-label="Orders"]')!;
      const box = t.parentElement!;
      return {
        page: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        table: box.scrollWidth - box.clientWidth,
      };
    });
    expect(overflow).toEqual({ page: 0, table: 0 });
  });
}

test('Rows per page offers 10, 20, 50 and 100; 20 is the default', async ({ page }) => {
  await openOrders(page);
  const rows = page.getByRole('table', { name: 'Orders' }).getByRole('row');
  await expect(rows).toHaveCount(21);

  await page.getByRole('combobox', { name: /rows per page/i }).click();
  await expect(page.getByRole('option')).toHaveText(['10', '20', '50', '100']);
  await page.getByRole('option', { name: '10', exact: true }).click();

  await expect(rows).toHaveCount(11); // header + 10
  await expect(page.getByText('1–10 of 26')).toBeVisible();
  await expect(page).toHaveURL(/size=10/);
});
