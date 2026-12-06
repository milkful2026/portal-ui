import { test, expect } from '@playwright/test';
import { loginAs, OPS_ADMIN } from './helpers';

// A 1x1 transparent PNG.
const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64',
);

test('Product image is chosen with a Browse button and uploads straight away', async ({ page }) => {
  await loginAs(page, OPS_ADMIN);
  await page.getByRole('link', { name: 'Catalog' }).click();
  await page.getByRole('link', { name: 'Cow Milk' }).click();
  await expect(page.getByRole('heading', { name: 'Cow Milk' })).toBeVisible();

  // No URL text box any more; a Browse/Change button instead.
  await expect(page.getByLabel('Image URL')).toHaveCount(0);
  await expect(page.getByText(/^(Browse…|Change image…)$/)).toBeVisible();

  // A file that isn't an allowed type is refused before uploading.
  const input = page.getByTestId('product-image-input');
  await input.setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
  await expect(page.getByText('Choose a JPG, PNG or WebP image.')).toBeVisible();

  // A PNG uploads at once and shows as the preview.
  await input.setInputFiles({ name: 'cow-milk.png', mimeType: 'image/png', buffer: PNG_1X1 });
  await expect(page.getByText('Image uploaded.')).toBeVisible();
  await expect(page.getByAltText('Product image preview')).toHaveAttribute('src', /^data:image\/png;base64,/);
  await expect(page.getByText('Change image…')).toBeVisible();

  // The upload counts as a saved change, so Save has nothing left to do.
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Nothing to save.')).toBeVisible();
});
