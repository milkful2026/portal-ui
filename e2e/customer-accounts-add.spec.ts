import { test, expect } from '@playwright/test';
import { loginAs, OPS_ADMIN } from './helpers';

function inDays(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

async function openAddCustomer(page: import('@playwright/test').Page) {
  await loginAs(page, OPS_ADMIN);
  await page.getByRole('link', { name: 'Customers', exact: true }).click();
  await page.getByRole('button', { name: 'Add Customer' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: 'Add customer' })).toBeVisible();
  return dialog;
}

async function fillValidCustomer(dialog: import('@playwright/test').Locator, mobile: string) {
  await dialog.getByLabel('Name').fill('Asha Patil');
  await dialog.getByLabel('Mobile').fill(mobile);
  await dialog.getByLabel('Email').fill('asha@example.com');
  await dialog.getByLabel('House / flat / street').fill('Flat 402, Sai Heights');
  await dialog.getByLabel('City').fill('Pune');
  await dialog.getByLabel('State').fill('Maharashtra');
  await dialog.getByLabel('Pincode').fill('411045');
  await dialog.getByLabel('Map location').fill('18.5590, 73.7868');
}

test('Adds a suspended customer, shown in the list and on their detail page', async ({ page }) => {
  const dialog = await openAddCustomer(page);

  // Nothing filled: every required field says what's missing, nothing is sent.
  await dialog.getByRole('button', { name: 'Add customer' }).click();
  await expect(dialog.getByText('Enter a 10-digit mobile number.')).toBeVisible();
  await expect(dialog.getByText('Enter a 6-digit pincode.')).toBeVisible();

  await fillValidCustomer(dialog, '98123 45678');
  await dialog.getByRole('combobox', { name: 'Account Type' }).click();
  await page.getByRole('option', { name: 'B2B (business)' }).click();
  await dialog.getByRole('combobox', { name: 'Status' }).click();
  await page.getByRole('option', { name: 'Suspended' }).click();
  await dialog.getByLabel('Reason').fill('Unpaid dues');
  await dialog.getByLabel('Suspended until').fill(inDays(10));
  await dialog.getByRole('button', { name: 'Add customer' }).click();

  await expect(dialog).toBeHidden();
  await expect(page.getByText('Asha Patil added.')).toBeVisible();
  const row = page.getByRole('row', { name: /Asha Patil/ });
  await expect(row).toContainText('+919812345678');
  await expect(row).toContainText('Suspended');
  await expect(row).toContainText('B2B');

  await row.getByRole('link', { name: 'Asha Patil' }).click();
  await expect(page.getByText('Flat 402, Sai Heights')).toBeVisible();
  await expect(page.getByText('Unpaid dues').first()).toBeVisible();
});

test('A mobile number that already belongs to a customer is refused', async ({ page }) => {
  const dialog = await openAddCustomer(page);

  await fillValidCustomer(dialog, '9876543210'); // Priya Sharma's number
  await dialog.getByRole('button', { name: 'Add customer' }).click();

  await expect(dialog.getByText('A customer with this mobile number already exists')).toBeVisible();
  await expect(dialog).toBeVisible();
});
