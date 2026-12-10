import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { testIds } from '../../src/contracts';

// Runs after the main suite (see playwright.config.ts) so these extra WebGL pages
// never compete with the viewer-budget checks for CPU.

// Returning visitor: skip the dashboard's first-visit welcome tour.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { try { localStorage.setItem('rotorforge.v1', JSON.stringify({ onboarded: true })); } catch { /* storage blocked */ } });
});

const launch = (page: Page) => page.getByRole('heading', { name: 'Wire a real quad. Then fly it.', level: 1 });
const dashboard = (page: Page) => page.getByRole('navigation', { name: 'Main', exact: true }).getByRole('link', { name: 'Dashboard' });

function trackErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  return errors;
}

test('the intro can be skipped to the launch page, and replayed from the dashboard', async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Skip intro' }).click();
  await expect(launch(page)).toBeVisible({ timeout: 15_000 });
  await expect(page).toHaveURL(/\/launch\/$/);
  // The launch page's main action opens the Flight lab.
  await page.getByRole('link', { name: 'Start building' }).first().click();
  await expect(page).toHaveURL(/#workshop$/);
  await page.goto('/#dashboard');
  await expect(dashboard(page)).toBeVisible();

  await page.getByRole('button', { name: 'Replay intro' }).first().click();
  await expect(page.getByRole('button', { name: 'Explode', exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: 'Rotorforge', level: 1 })).toHaveCount(0, { timeout: 15_000 });
  await expect(dashboard(page)).toBeVisible();

  // The detailed assembly workshop lives on as the dashboard's Flight lab.
  await page.getByRole('navigation', { name: 'Main', exact: true }).getByRole('link', { name: 'Flight lab' }).click();
  // The bench starts empty: nothing loads until a build is brought in.
  await expect(page.getByRole('heading', { name: 'Flight lab', level: 1 })).toBeVisible();
  await expect(page.getByTestId(testIds.viewer)).toHaveCount(0);
  await page.getByRole('button', { name: 'Try the 5-inch starter' }).click();
  await expect(page.getByTestId(testIds.viewer)).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText('On the bench')).toBeVisible();
  expect(errors).toEqual([]);
});

test.describe('with reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });
  test('the intro explodes without animation and hands over immediately', async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto('/');
    const explode = page.getByRole('button', { name: 'Explode', exact: true });
    await expect(explode).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(launch(page)).toBeVisible({ timeout: 10_000 });
    expect(errors).toEqual([]);
  });
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test('the intro fits the screen and reaches the launch page', async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto('/');
    const explode = page.getByRole('button', { name: 'Explode', exact: true });
    await expect(explode).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await explode.tap();
    await expect(launch(page)).toBeVisible({ timeout: 15_000 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    expect(errors).toEqual([]);
  });
});

test.describe('on a dark-mode system', () => {
  test.use({ colorScheme: 'dark' });
  test('the intro wordmark stays dark and clicks never flip the dashboard theme', async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto('/');
    const mark = page.getByRole('heading', { name: 'Rotorforge', level: 1 });
    await expect(mark).toBeVisible();
    // Wait for the dashboard stylesheet to preload, then check the wordmark is still dark ink.
    await page.waitForTimeout(1500);
    const ink = await mark.evaluate((el) => getComputedStyle(el).color);
    const [r, g, b] = (ink.match(/\d+/g) ?? []).map(Number);
    expect((r ?? 255) + (g ?? 255) + (b ?? 255)).toBeLessThan(150);

    // A hash change alone keeps the intro page; load the dashboard route fresh.
    await page.goto('/#dashboard');
    await page.reload();
    await expect(dashboard(page)).toBeVisible({ timeout: 15_000 });
    const bg = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    const before = await bg();
    for (let i = 0; i < 4; i += 1) await page.locator('#view').click({ position: { x: 20, y: 20 } });
    await page.getByRole('navigation', { name: 'Main', exact: true }).getByRole('link', { name: 'Parts' }).click();
    expect(await page.evaluate(() => document.documentElement.dataset['theme'])).toBe('light');
    expect(await bg()).toBe(before);
    expect(await page.evaluate(() => document.documentElement.hasAttribute('aria-current'))).toBe(false);
    expect(errors).toEqual([]);
  });
});
