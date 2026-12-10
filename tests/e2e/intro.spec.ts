import { expect, test } from '@playwright/test';

test('the opening screen explodes the aircraft into the launch page', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Rotorforge', level: 1 })).toBeVisible();
  await page.getByRole('button', { name: 'Explode', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Wire a real quad. Then fly it.', level: 1 })).toBeVisible({ timeout: 15_000 });
  await expect(page).toHaveURL(/\/launch\/$/);
  expect(errors).toEqual([]);
});

test('a first visit to the dashboard opens the welcome tour', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto('/#dashboard');
  // First visit: the welcome tour opens over the dashboard and can be skipped.
  await page.getByRole('dialog').getByRole('button', { name: 'Skip', exact: true }).click();
  const nav = page.getByRole('navigation', { name: 'Main', exact: true });
  await expect(nav.getByRole('link', { name: 'Dashboard' })).toHaveAttribute('aria-current', 'page');
  await expect(nav.getByRole('link', { name: 'Flight lab' })).toBeVisible();
  // Starting from a starter build offers Undo, then the dashboard leads with that build and its next step.
  await page.getByRole('button', { name: 'Use this build: Tiny Whoop Trainer' }).click();
  await expect(page.getByRole('button', { name: 'Undo' })).toBeVisible();
  await page.goto('/#dashboard');
  await expect(page.getByRole('heading', { name: 'Tiny Whoop Trainer', level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: '5" Freestyle FPV', level: 3, exact: true })).toBeVisible();
  await expect(page.locator('.v-dash [aria-current="step"]')).toContainText('Simulated');
  expect(errors).toEqual([]);
});

test('a design made in Build is assembled in the Flight lab, and sizes the lab lacks are told why', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => { if (!localStorage.getItem('rotorforge.v1')) localStorage.setItem('rotorforge.v1', JSON.stringify({ onboarded: true })); });
  await page.goto('/#dashboard');
  // A tiny whoop has no Flight lab model: the dashboard says so instead of offering it.
  await page.getByRole('button', { name: 'Use this build: Tiny Whoop Trainer' }).click();
  await page.goto('/#dashboard');
  await expect(page.getByText('The Flight lab has 5-inch and 7-inch quads so far.', { exact: false })).toBeVisible();
  // A 5-inch design goes from Build onto the bench as the lab's 5-inch quad.
  await page.getByRole('button', { name: 'Use this build: 5" Freestyle FPV' }).click();
  await expect(page).toHaveURL(/#build$/);
  await page.getByRole('button', { name: 'Assemble in Flight lab' }).click();
  await expect(page).toHaveURL(/#workshop$/);
  await expect(page.getByText('On the bench')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText('5" Freestyle FPV', { exact: true })).toBeVisible();
  await page.getByText("Your parts and the lab's").click();
  await expect(page.getByText('Yours: Stretch-X 5-inch Freestyle Frame')).toBeVisible();
  // Change build empties the bench again.
  await page.getByRole('button', { name: 'Change build' }).click();
  await expect(page.getByRole('heading', { name: 'Flight lab', level: 1 })).toBeVisible();
  await expect(page.getByRole('button', { name: /Bring in/ }).first()).toBeVisible();
  expect(errors).toEqual([]);
});
