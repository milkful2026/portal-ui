import { test, expect } from '@playwright/test';
import { loginAs, SUPER_ADMIN } from './helpers';

// Scenario: Super-Admin creates a new admin account (spec §10)
test('Super-Admin creates a new admin account', async ({ page }) => {
  await loginAs(page, SUPER_ADMIN);
  await page.getByRole('link', { name: 'Users', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Users', exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Add User' }).click();

  const dialog = page.getByRole('dialog');
  const email = `new.finance.${Date.now()}@freshoza.in`;
  await dialog.getByLabel('Name').fill('New Finance Admin');
  await dialog.getByLabel('Email').fill(email);
  // Multi-select: pick two roles, then close the menu.
  await dialog.getByLabel('Roles').click();
  await page.getByRole('option', { name: /^Finance/ }).click();
  await page.getByRole('option', { name: /^Support/ }).click();
  await page.keyboard.press('Escape');

  await dialog.getByRole('button', { name: 'Create' }).click();

  await expect(page.getByText(`Admin account created. An invitation has been sent to ${email}.`)).toBeVisible();

  const row = page.getByRole('row', { name: new RegExp(email) });
  await expect(row).toBeVisible();
  await expect(row.getByText('Finance', { exact: true })).toBeVisible();
  await expect(row.getByText('Support', { exact: true })).toBeVisible();
  await expect(row.getByText('Pending', { exact: true })).toBeVisible();
});
