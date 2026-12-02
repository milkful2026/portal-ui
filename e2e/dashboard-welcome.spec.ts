import { test, expect } from '@playwright/test';
import { loginAs, SUPER_ADMIN } from './helpers';

// Regression test: AuthContext previously derived `user` (and therefore
// the Dashboard's "Welcome, {email}" text) from the access token. Real
// Cognito access tokens never carry an `email` claim (confirmed against
// the real backend) — only ID tokens do, per standard OIDC identity vs.
// authorization token separation — so against the real backend this
// always rendered "Welcome, undefined". The mock previously put `email`
// on both tokens it built, which is exactly why no mocked test caught
// this; buildMockJwt/handlers.ts now omit it from the access token too,
// matching the real contract, so this test has real teeth.
test('Header shows the signed-in admin\'s name, not "undefined"', async ({ page }) => {
  await loginAs(page, SUPER_ADMIN);

  // The name now comes from GET /v1/admin/me/access (seeded mock admin).
  await expect(page.getByText('Welcome, Sunita Rao')).toBeVisible();
  await expect(page.getByText(/undefined/)).toHaveCount(0);
  await expect(page.getByText('undefined')).toHaveCount(0);
});
