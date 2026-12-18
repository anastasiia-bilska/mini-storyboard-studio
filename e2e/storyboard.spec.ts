import { expect, test, type Page } from '@playwright/test';
import { EXAMPLE_SCENE } from '../shared/src/fixtures';

const shotRow = (page: Page, shotNumber: number) =>
  page.getByRole('listitem').filter({ hasText: new RegExp(`\\bShot ${shotNumber}\\b`) });

test('Anya goes from scene to all shots approved', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Scene text').fill(EXAMPLE_SCENE);
  await page.getByRole('button', { name: 'Split into shots' }).click();
  await expect(page.getByRole('listitem')).toHaveCount(9);

  await page.getByRole('button', { name: /Generate all/ }).click();
  // Test mode fails the first take of shots 2 and 5.
  await expect(page.getByText('Failed', { exact: true })).toHaveCount(2, { timeout: 15_000 });

  for (const shotNumber of [2, 5]) {
    await shotRow(page, shotNumber).click();
    await page.getByRole('button', { name: 'Generate new take' }).click();

    await expect(shotRow(page, shotNumber).getByText('Done', { exact: true })).toBeVisible({
      timeout: 15_000,
    });
  }

  for (let shotNumber = 1; shotNumber <= 9; shotNumber++) {
    await shotRow(page, shotNumber).click();

    await expect(shotRow(page, shotNumber).getByText('Done', { exact: true })).toBeVisible({
      timeout: 15_000,
    });

    await page.getByRole('button', { name: 'Approve' }).click();
  }

  await expect(page.getByText('9 of 9 shots approved')).toBeVisible();
  await page.reload();
  await expect(page.getByText('9 of 9 shots approved')).toBeVisible();
});
