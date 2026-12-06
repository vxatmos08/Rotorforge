import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { testIds } from '../../src/contracts';

// Runs after the main suite (see playwright.config.ts) so these extra WebGL pages
// never compete with the viewer-budget checks for CPU.

function trackErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  return errors;
}

test('the intro can be skipped with the button or Escape, and replayed from the workshop', async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Skip intro' }).click();
  await expect(page.getByTestId(testIds.viewer)).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('heading', { name: 'Rotorforge', level: 1 })).toHaveCount(0, { timeout: 15_000 });
  await expect(page).toHaveURL(/#workshop$/);

  await page.getByRole('button', { name: 'Rotorforge, replay the intro' }).click();
  await expect(page.getByRole('button', { name: 'Explode', exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: 'Rotorforge', level: 1 })).toHaveCount(0, { timeout: 15_000 });
  await expect(page.getByTestId(testIds.viewer)).toBeVisible();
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
    await expect(page.getByTestId(testIds.viewer)).toBeVisible({ timeout: 10_000 });
    await expect(page.getByRole('heading', { name: 'Rotorforge', level: 1 })).toHaveCount(0, { timeout: 5_000 });
    expect(errors).toEqual([]);
  });
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test('the intro fits the screen and reaches the workshop', async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto('/');
    const explode = page.getByRole('button', { name: 'Explode', exact: true });
    await expect(explode).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await explode.tap();
    await expect(page.getByTestId(testIds.viewer)).toBeVisible({ timeout: 15_000 });
    expect(errors).toEqual([]);
  });
});
