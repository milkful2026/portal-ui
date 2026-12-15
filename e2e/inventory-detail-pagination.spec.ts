import { test, expect } from '@playwright/test';
import { loginAs, OPS_ADMIN } from './helpers';

// The Batches and Audit Trail tables show 10 rows per page and sort by
// any column (newest first by default).
test('Audit Trail pages at 10 rows and sorts by column', async ({ page }) => {
  test.setTimeout(90_000);
  await loginAs(page, OPS_ADMIN);
  await page.getByRole('link', { name: 'Inventory', exact: true }).click();
  await page.getByRole('link', { name: 'product-1' }).click();
  await expect(page.getByRole('heading', { name: 'product-1' })).toBeVisible();

  const audit = page.getByRole('table', { name: 'Audit Trail' });
  const auditRows = audit.locator('tbody tr');
  const before = await auditRows.count();

  // Add audit entries until there are 11, so a second page exists.
  for (let i = before; i < 11; i++) {
    await page.getByRole('button', { name: 'Adjust' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Quantity').fill('1');
    await dialog.getByLabel('Reason').fill(`Pagination check ${i + 1}`);
    await dialog.getByRole('button', { name: 'Adjust' }).click();
    await expect(dialog).toBeHidden();
  }

  await expect(auditRows).toHaveCount(10);
  await expect(page.getByText('1–10 of 11')).toBeVisible();

  await page.getByRole('button', { name: 'Go to next page' }).last().click();
  await expect(auditRows).toHaveCount(1);
  await expect(page.getByText('11–11 of 11')).toBeVisible();

  // "Modified By" shows who made each change by name, never an id.
  await page.getByRole('button', { name: 'Go to previous page' }).last().click();
  await expect(audit.getByRole('columnheader', { name: 'Modified By' })).toBeVisible();
  await expect(auditRows.first().getByRole('cell', { name: 'Vikram Shah' })).toBeVisible();
  await page.getByRole('button', { name: 'Go to next page' }).last().click();

  // Newest first by default: the last adjustment made tops page one.
  const timestampHeader = audit.getByRole('columnheader', { name: 'Timestamp' });
  await expect(timestampHeader).toHaveAttribute('aria-sort', 'descending');
  await page.getByRole('button', { name: 'Go to previous page' }).last().click();
  await expect(auditRows.first()).toContainText('Pagination check 11');

  // Sorting by another column re-orders every row and goes back to page 1.
  await page.getByRole('button', { name: 'Go to next page' }).last().click();
  await audit.getByRole('button', { name: 'Reason' }).click();
  await expect(audit.getByRole('columnheader', { name: 'Reason' })).toHaveAttribute('aria-sort', 'ascending');
  await expect(timestampHeader).not.toHaveAttribute('aria-sort', 'descending');
  await expect(page.getByText('1–10 of 11')).toBeVisible();
  await audit.getByRole('button', { name: 'Reason' }).click();
  await expect(audit.getByRole('columnheader', { name: 'Reason' })).toHaveAttribute('aria-sort', 'descending');

  // Batches opens newest received first.
  await expect(
    page.getByRole('table', { name: 'Batches' }).getByRole('columnheader', { name: 'Received Date' }),
  ).toHaveAttribute('aria-sort', 'descending');

  // Batches has its own pager, independent of the audit one.
  const batchRows = page.getByRole('table', { name: 'Batches' }).locator('tbody tr');
  expect(await batchRows.count()).toBeLessThanOrEqual(10);
  await expect(page.getByText(/^\d+–\d+ of \d+$/)).toHaveCount(2);
});
