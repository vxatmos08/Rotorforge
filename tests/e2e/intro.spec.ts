import { expect, test } from '@playwright/test';

test('the opening screen explodes the aircraft into the RotorForge dashboard', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Rotorforge', level: 1 })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Main', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Explode', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Rotorforge', level: 1 })).toHaveCount(0, { timeout: 15_000 });
  await expect(page).toHaveURL(/#dashboard$/);
  // First visit: the welcome tour opens over the dashboard and can be skipped.
  await page.getByRole('dialog').getByRole('button', { name: 'Skip', exact: true }).click();
  const nav = page.getByRole('navigation', { name: 'Main', exact: true });
  await expect(nav.getByRole('link', { name: 'Dashboard' })).toHaveAttribute('aria-current', 'page');
  await expect(nav.getByRole('link', { name: 'Flight lab' })).toBeVisible();
  expect(errors).toEqual([]);
});
