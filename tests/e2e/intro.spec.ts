import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { testIds } from '../../src/contracts';

function trackErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  return errors;
}

test('the opening screen explodes the aircraft into the workshop', async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Rotorforge', level: 1 })).toBeVisible();
  await expect(page.getByTestId(testIds.workbench)).toBeHidden();
  await page.getByRole('button', { name: 'Explode', exact: true }).click();
  await expect(page.getByTestId(testIds.viewer)).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('button', { name: 'Explode', exact: true })).toHaveCount(0, { timeout: 15_000 });
  await expect(page.getByRole('heading', { name: 'Rotorforge', level: 1 })).toHaveCount(0, { timeout: 15_000 });
  await expect(page).toHaveURL(/#workshop$/);
  expect(errors).toEqual([]);
});
