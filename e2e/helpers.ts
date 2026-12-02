import { Page, expect } from '@playwright/test';

export const SUPER_ADMIN = { email: 'superadmin@freshoza.in', password: 'Passw0rd!' };
export const OPS_ADMIN = { email: 'ops@freshoza.in', password: 'Passw0rd!' };
export const FINANCE_ADMIN = { email: 'finance@freshoza.in', password: 'Passw0rd!' };
export const MOCK_TOTP_CODE = '123456';

export async function loginAs(page: Page, creds: { email: string; password: string }, code = MOCK_TOTP_CODE) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(creds.email);
  await page.getByLabel('Password').fill(creds.password);
  await page.getByRole('button', { name: 'Log In' }).click();

  await expect(page.getByLabel('Verification code')).toBeVisible();
  await page.getByLabel('Verification code').fill(code);
  await page.getByRole('button', { name: 'Verify' }).click();

  // Wait until login has really finished (session stored and page access
  // loaded, so the app shell renders) before returning. Otherwise a test
  // that immediately calls page.goto() can reload the page mid-login and
  // land back on /login.
  if (code === MOCK_TOTP_CODE) {
    await expect(page.getByRole('button', { name: 'Log out' })).toBeVisible();
  }
}
