import { test, expect, Page } from '@playwright/test';
import { loginAs, OPS_ADMIN, SUPER_ADMIN } from './helpers';

// MA-166: offline B2B sales, in mock mode. Mock data lives in the browser and
// resets on a full page load, so these tests move around by clicking.

function istDay(offsetDays = 0): string {
  return new Date(Date.now() + 330 * 60_000 + offsetDays * 86_400_000).toISOString().slice(0, 10);
}

async function openRecordForm(page: Page) {
  await page.getByRole('link', { name: 'Orders', exact: true }).click();
  await page.getByRole('link', { name: 'Record offline sale' }).click();
  await expect(page.getByRole('heading', { name: 'Record offline sale' })).toBeVisible();
}

async function pickCustomer(page: Page, search: string, name: RegExp) {
  await page.getByLabel('Customer').fill(search);
  await page.getByRole('option', { name }).click();
}

async function setLine(page: Page, n: number, product: string, option: RegExp, qty: string) {
  const row = page.getByRole('row', { name: `Line ${n}` });
  await row.getByLabel('Product').fill(product);
  await page.getByRole('option', { name: option }).click();
  await row.getByLabel('Qty').fill(qty);
}

async function choosePayment(page: Page, method: string, reference?: string) {
  await page.getByRole('combobox', { name: 'Payment method' }).click();
  await page.getByRole('option', { name: method, exact: true }).click();
  if (reference !== undefined) await page.getByLabel('Payment reference no.').fill(reference);
}

/** Records a sale for Rohan Enterprises and waits for its detail page. */
async function recordSale(
  page: Page,
  { qty = '50', method = 'Cash', reference, saleDate }: { qty?: string; method?: string; reference?: string; saleDate?: string } = {},
) {
  await openRecordForm(page);
  await pickCustomer(page, 'Rohan', /Rohan Enterprises/);
  await setLine(page, 1, 'Buffalo', /Buffalo Milk/, qty);
  if (saleDate) await page.getByLabel('Sale date').fill(saleDate);
  await choosePayment(page, method, reference);
  await page.getByRole('button', { name: 'Record sale' }).click();
  await expect(page).toHaveURL(/\/orders\/ord_off_\d+$/);
}

test('Records an offline sale for a B2B customer', async ({ page }) => {
  await loginAs(page, OPS_ADMIN);
  await openRecordForm(page);

  await pickCustomer(page, 'Rohan', /Rohan Enterprises/);
  await expect(page.getByLabel('Sold by')).toHaveValue('Vikram Shah');
  await setLine(page, 1, 'Cow', /Cow Milk/, '50');
  // Prefilled with the B2B price.
  await expect(page.getByLabel('Selling price, line 1')).toHaveValue('60.00');
  await expect(page.getByText('Total before GST: ₹3,000.00')).toBeVisible();
  await choosePayment(page, 'UPI', '418273650912');
  await page.getByRole('button', { name: 'Record sale' }).click();

  await expect(page).toHaveURL(/\/orders\/ord_off_\d+$/);
  await expect(page.getByText('Offline sale recorded')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Offline sale' })).toBeVisible();
  await expect(page.getByText('418273650912')).toBeVisible();
  await expect(page.getByRole('table', { name: 'Sale lines' })).toContainText('Total before GST');
  // App-order cancel isn't offered for an offline sale.
  await expect(page.getByRole('button', { name: 'Cancel order' })).toHaveCount(0);
});

test('Only Active B2B customers are offered', async ({ page }) => {
  await loginAs(page, OPS_ADMIN);
  await openRecordForm(page);
  const customer = page.getByLabel('Customer');

  await customer.fill('Karthik'); // B2B but Suspended
  await expect(page.getByText('No active B2B customer matches')).toBeVisible();
  await customer.fill('Priya'); // B2C
  await expect(page.getByText('No active B2B customer matches')).toBeVisible();
  await customer.fill('Rohan');
  await expect(page.getByRole('option')).toHaveCount(1);
  await expect(page.getByRole('option')).toContainText('Rohan Enterprises');
});

test('Short stock blocks the sale and keeps the form', async ({ page }) => {
  await loginAs(page, OPS_ADMIN);
  await openRecordForm(page);
  await pickCustomer(page, 'Rohan', /Rohan Enterprises/);
  await setLine(page, 1, 'Set Curd', /Set Curd/, '12');
  await choosePayment(page, 'Cash');
  await page.getByRole('button', { name: 'Record sale' }).click();

  await expect(page.getByText(/Not enough stock for 1 product/)).toBeVisible();
  await expect(page.getByText('Only 5 available')).toBeVisible();
  await expect(page).toHaveURL(/\/orders\/offline\/new$/);
  await expect(page.getByRole('row', { name: 'Line 1' }).getByLabel('Qty')).toHaveValue('12');
});

test('Reference is required for UPI and optional for cash', async ({ page }) => {
  await loginAs(page, OPS_ADMIN);
  await openRecordForm(page);
  await pickCustomer(page, 'Rohan', /Rohan Enterprises/);
  await setLine(page, 1, 'Cow', /Cow Milk/, '2');
  await choosePayment(page, 'UPI');
  await page.getByRole('button', { name: 'Record sale' }).click();
  await expect(page.getByText('Enter the payment reference')).toBeVisible();

  await choosePayment(page, 'Cash');
  await page.getByRole('button', { name: 'Record sale' }).click();
  await expect(page).toHaveURL(/\/orders\/ord_off_\d+$/);
});

test('A future sale date is rejected', async ({ page }) => {
  await loginAs(page, OPS_ADMIN);
  await openRecordForm(page);
  await page.getByLabel('Sale date').fill(istDay(1));
  await page.getByLabel('Sale date').blur();
  await expect(page.getByText("Sale date can't be in the future")).toBeVisible();
});

test('A double click records one sale', async ({ page }) => {
  await loginAs(page, OPS_ADMIN);
  await openRecordForm(page);
  await pickCustomer(page, 'Rohan', /Rohan Enterprises/);
  await setLine(page, 1, 'Cow', /Cow Milk/, '3');
  await choosePayment(page, 'Cash');
  await page.getByRole('button', { name: 'Record sale' }).dblclick();
  await expect(page).toHaveURL(/\/orders\/ord_off_\d+$/);

  await page.getByRole('link', { name: 'Back to Orders' }).click();
  await page.getByRole('combobox', { name: 'Type' }).click();
  await page.getByRole('option', { name: 'Offline' }).click();
  await expect(page.getByRole('table', { name: 'Orders' }).getByRole('row')).toHaveCount(2); // header + 1
});

test('SuperAdmin edits quantities with a reason', async ({ page }) => {
  await loginAs(page, SUPER_ADMIN);
  await recordSale(page, { qty: '50' });

  await page.getByRole('link', { name: 'Edit' }).click();
  await expect(page.getByRole('heading', { name: 'Edit offline sale' })).toBeVisible();
  await page.getByRole('row', { name: 'Line 1' }).getByLabel('Qty').fill('40');
  await page.getByLabel('Reason for change').fill('Customer returned 10');
  await page.getByRole('button', { name: 'Save changes' }).click();

  await expect(page.getByRole('table', { name: 'Sale lines' })).toContainText('40');
  const history = page.getByRole('list', { name: 'Change history' });
  await expect(history.getByRole('listitem').first()).toContainText('50 → 40');
  await expect(history.getByRole('listitem').first()).toContainText('Customer returned 10');
});

test('SuperAdmin cancels a sale', async ({ page }) => {
  await loginAs(page, SUPER_ADMIN);
  await recordSale(page);

  await page.getByRole('button', { name: 'Cancel sale' }).click();
  const dialog = page.getByRole('dialog', { name: 'Cancel offline sale?' });
  await dialog.getByLabel('Reason').fill('Entered twice');
  await dialog.getByRole('button', { name: 'Cancel sale' }).click();

  await expect(page.getByText('Sale cancelled. Stock returned.')).toBeVisible();
  await expect(page.getByText('Cancelled', { exact: true }).first()).toBeVisible();
  await expect(page.getByRole('link', { name: 'Edit' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Cancel sale' })).toHaveCount(0);
  await expect(page.getByRole('list', { name: 'Change history' })).toContainText('Cancelled');
});

test("Non-SuperAdmin can't edit or cancel", async ({ page }) => {
  await loginAs(page, OPS_ADMIN);
  await recordSale(page);
  const url = page.url();

  await expect(page.getByRole('link', { name: 'Edit' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Cancel sale' })).toHaveCount(0);
  await page.goto(`${url}/offline/edit`);
  await expect(page).toHaveURL(/\/403$/);
});

test('Credit sale is listed as unpaid, and any Orders admin can mark it paid', async ({ page }) => {
  await loginAs(page, OPS_ADMIN);
  await recordSale(page, { qty: '10', method: 'Credit', saleDate: istDay(-2) }); // 10 × ₹84
  await expect(page.getByText('Unpaid', { exact: true })).toBeVisible();

  await page.getByRole('link', { name: 'Back to Orders' }).click();
  await page.getByRole('combobox', { name: 'Type' }).click();
  await page.getByRole('option', { name: 'Offline' }).click();
  await page.getByRole('combobox', { name: 'Payment' }).click();
  await page.getByRole('option', { name: 'Unpaid' }).click();
  await expect(page).toHaveURL(/paymentStatus=UNPAID/);
  await expect(page.getByText('1 unpaid sale · ₹840.00')).toBeVisible();
  const table = page.getByRole('table', { name: 'Orders' });
  await expect(table.getByRole('row')).toHaveCount(2);
  await table.getByRole('link', { name: /ord_off_/ }).click();

  await page.getByRole('button', { name: 'Mark as paid' }).click();
  const dialog = page.getByRole('dialog', { name: 'Mark sale as paid' });
  await dialog.getByRole('combobox', { name: 'Received via' }).click();
  await page.getByRole('option', { name: 'UPI' }).click();
  await dialog.getByRole('button', { name: 'Mark as paid' }).click();
  await expect(dialog.getByText('Enter the payment reference')).toBeVisible();
  await dialog.getByLabel('Payment reference no.').fill('998877');
  await dialog.getByRole('button', { name: 'Mark as paid' }).click();

  await expect(page.getByText('Payment recorded')).toBeVisible();
  await expect(page.getByText(/via UPI, ref 998877 · recorded by Vikram Shah/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Mark as paid' })).toHaveCount(0);
  await expect(page.getByRole('list', { name: 'Change history' }).getByRole('listitem').first()).toContainText(
    'Marked paid',
  );
  // Undoing it is a SuperAdmin correction.
  await expect(page.getByRole('button', { name: 'Mark as unpaid' })).toHaveCount(0);
});
