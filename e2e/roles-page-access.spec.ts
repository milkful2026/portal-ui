import { test, expect, Page } from '@playwright/test';
import { loginAs, FINANCE_ADMIN, MOCK_TOTP_CODE, SUPER_ADMIN } from './helpers';

// The MSW mock backend keeps its data in page memory, so a full reload
// (page.goto) or a second browser context starts from fresh seed data.
// These tests therefore log in once, then move around and switch users
// with client-side navigation only.

async function openRolesPage(page: Page) {
  await expect(page.getByText(/^Welcome, /)).toBeVisible();
  await page.getByRole('link', { name: 'Roles & Access' }).click();
  await expect(page.getByRole('heading', { name: 'Roles & Access' })).toBeVisible();
}

/** Log out and back in as someone else without reloading the page. */
async function switchUser(page: Page, creds: { email: string; password: string }) {
  await page.getByRole('button', { name: 'Log out' }).click();
  await page.getByLabel('Email').fill(creds.email);
  await page.getByLabel('Password').fill(creds.password);
  await page.getByRole('button', { name: 'Log In' }).click();
  await page.getByLabel('Verification code').fill(MOCK_TOTP_CODE);
  await page.getByRole('button', { name: 'Verify' }).click();
  await expect(page.getByText(/^Welcome, /)).toBeVisible();
}

test('SuperAdmin grants a page to a role and its users can open it', async ({ page }) => {
  await loginAs(page, SUPER_ADMIN);
  await openRolesPage(page);

  // SuperAdmin is locked: every page, no edit/delete.
  const superRow = page.getByRole('row', { name: /SuperAdmin/ });
  await expect(superRow.getByRole('button', { name: 'Edit SuperAdmin' })).toBeDisabled();
  await expect(superRow.getByRole('button', { name: 'Delete SuperAdmin' })).toBeDisabled();

  // Give Finance the Inventory page.
  const financeRow = page.getByRole('row', { name: /^Finance/ });
  await financeRow.getByRole('button', { name: 'Edit Finance' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Inventory').check();
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Role "Finance" updated.')).toBeVisible();
  await expect(financeRow.getByLabel('Can open Inventory')).toBeVisible();

  // A Finance user now sees Inventory, but still not Catalog or role management.
  await switchUser(page, FINANCE_ADMIN);
  await expect(page.getByRole('link', { name: 'Inventory', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Catalog' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Roles & Access' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Inventory', exact: true }).click();
  await expect(page.getByRole('heading', { name: '403 — Permission denied' })).toHaveCount(0);
});

test('SuperAdmin creates a role and cannot delete one still in use', async ({ page }) => {
  await loginAs(page, SUPER_ADMIN);
  await openRolesPage(page);

  await page.getByRole('button', { name: 'Add Role' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Role name').fill('Warehouse');
  await dialog.getByLabel('Catalog').check();
  await dialog.getByRole('button', { name: 'Create' }).click();
  await expect(page.getByText('Role "Warehouse" created.')).toBeVisible();

  const row = page.getByRole('row', { name: /^Warehouse/ });
  await expect(row.getByLabel('Can open Catalog')).toBeVisible();
  await expect(row.getByLabel('Cannot open Inventory')).toBeVisible();

  // Ops is assigned to a seeded user, so it can't be deleted.
  await expect(page.getByRole('row', { name: /^Ops/ }).getByRole('button', { name: 'Delete Ops' })).toBeDisabled();

  // The new, unused role can be.
  await row.getByRole('button', { name: 'Delete Warehouse' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByText('Role "Warehouse" deleted.')).toBeVisible();
  await expect(page.getByRole('row', { name: /^Warehouse/ })).toHaveCount(0);
});
