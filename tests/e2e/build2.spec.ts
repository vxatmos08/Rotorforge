import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { testIds } from '../../src/contracts';
import { build } from '../../src/data/build2';
import { assemblyOrder } from '../acceptance/build2-fixtures';

// The Flight lab starts with an empty bench; put the 5-inch starter on it so these tests reach the workshop directly.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem('rotorforge.v1')) return;
    const parts = { frame: 'frame-fs5', motor: 'motor-2207', prop: 'prop-5x3', esc: 'esc-45a', fc: 'fc-f7', battery: 'bat-6s-1500', camera: 'cam-digital-fpv', sensors: [] };
    const project = { id: 'lab5', name: '5" Freestyle FPV', category: 'drone', template: 'tpl-fpv5', createdAt: 1, updatedAt: 1, owner: 'guest', members: ['guest'], shareCode: 'LAB005', parts, payloadG: 0, code: null, simRuns: [], notes: '' };
    localStorage.setItem('rotorforge.v1', JSON.stringify({ onboarded: true, projects: [project], currentId: 'lab5', learned: [], labProjectId: 'lab5' }));
  });
});


const integratedBudget = { drawCalls: 330, triangles: 65_000 };
const prohibitedAsset = /\.(avif|bmp|gif|ico|jpe?g|png|svg|tiff?|webp|bin|dae|fbx|glb|gltf|obj|ply|stl|usd[az]?)$/i;
const currency = /[$₹€£¥₩₽]\s*\d|\b(?:USD|INR|EUR|GBP|JPY|CAD|AUD|CNY)\s*\d|\d\s*(?:USD|INR|EUR|GBP|JPY|CAD|AUD|CNY)\b/i;

function trackBrowser(page: Page) {
  const errors: string[] = [];
  const assets: string[] = [];
  page.on('pageerror', ({ message }) => errors.push(message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  page.on('response', (response) => {
    const { pathname } = new URL(response.url());
    if (response.ok() && (prohibitedAsset.test(pathname) || response.headers()['content-type']?.startsWith('image/'))) assets.push(pathname);
  });
  return async () => {
    expect((await page.locator('body').innerText())).not.toMatch(currency);
    expect(errors).toEqual([]);
    expect(assets).toEqual([]);
  };
}

test('Build 2 comparison opens its procedural catalog, parts and quiz within the workshop budget', async ({ page }) => {
  test.setTimeout(75_000);
  const verifyBrowser = trackBrowser(page);
  await page.goto('/#workshop');
  const selector = page.getByTestId(testIds.buildSelect);
  await expect(selector).toHaveValue('build1');
  await page.getByRole('button', { name: 'Compare builds' }).click();
  const row = page.getByTestId(testIds.comparisonRow(build.id));
  const { weight, thrust, hoverCurrent, flightTime } = build.reference;
  const motor = build.parts.find(({ details }) => details.kind === 'motor')?.details;
  if (motor?.kind !== 'motor') throw new Error('Build 2 catalog is missing its motor.');
  await expect(row.getByRole('cell')).toHaveText([
    build.sizeClass, `${Number((build.wheelbaseM.value * 1000).toFixed(2))} mm`, `${motor.spec.kvRpmPerV.value} KV`,
    build.comparison.prop, build.comparison.battery, `${Number((weight.nominal.value * 1000).toFixed(2))} g`,
    `${(thrust.nominal.value / (9.80665 * weight.nominal.value)).toFixed(2)}×`,
    `${hoverCurrent.nominal.value} A`, `${flightTime.nominal.value} s`, build.comparison.flightController, build.comparison.autonomy,
  ]);
  await row.getByRole('button', { name: build.title }).click();
  await expect(selector).toHaveValue('build2');

  const viewer = page.getByTestId(testIds.viewer);
  await expect(viewer.locator('canvas')).toBeVisible();
  await expect(page.getByTestId(testIds.fps)).toBeVisible();
  for (const [attr, max] of [['data-draw-calls', integratedBudget.drawCalls], ['data-triangles', integratedBudget.triangles]] as const) {
    await expect(viewer).toHaveAttribute(attr, /^[1-9]\d*$/);
    expect(Number(await viewer.getAttribute(attr)), attr).toBeLessThanOrEqual(max);
  }
  const details = page.getByTestId(testIds.partDetails);
  for (const part of build.parts) {
    await page.getByTestId(testIds.part(part.id)).click();
    for (const text of [part.name, part.function, part.connections]) await expect(details).toContainText(text);
  }

  await page.getByRole('button', { name: 'Find the part' }).click();
  const prompt = page.getByTestId(testIds.quizPrompt);
  const score = page.getByTestId(testIds.quizScore);
  const target = () => prompt.getAttribute('data-part-id');
  const first = await target();
  if (!first) throw new Error('The quiz did not expose its first target.');
  await page.getByTestId(testIds.quizHint).click();
  await page.getByTestId(testIds.part(first)).click();
  await expect(score).toHaveText('Score 0');
  await expect(prompt).not.toHaveAttribute('data-part-id', first);
  const second = await target();
  if (!second) throw new Error('The quiz did not expose its second target.');
  await page.getByTestId(testIds.part(second)).click();
  await expect(score).toHaveText('Score 1');
  await verifyBrowser();
});

test('guided Build 2 checks the latch, flies in a worker and drops the training package', async ({ page }) => {
  test.setTimeout(150_000);
  page.setDefaultTimeout(12_000);
  const verifyBrowser = trackBrowser(page);
  await page.goto('/#workshop');
  await page.getByTestId(testIds.buildSelect).selectOption(build.id);
  const workbench = page.getByTestId(testIds.workbench);
  const tray = page.getByTestId(testIds.partsTray);
  const power = page.getByTestId(testIds.power);
  const fly = page.getByTestId(testIds.fly);
  const issues = page.getByTestId(testIds.assemblyIssue).and(page.locator('[data-severity="error"]'));
  await expect(fly).toBeDisabled();

  await test.step('Mount, wire and verify the loaded aircraft through workshop controls', async () => {
    for (const { action, title } of assemblyOrder()) {
      switch (action.type) {
        case 'place':
          await tray.getByTestId(testIds.part(action.placement.partId)).click();
          await workbench.getByTestId(testIds.mount(action.placement.mountId)).click();
          break;
        case 'connect':
          await workbench.getByTestId(testIds.port(action.connection.from.partId, action.connection.from.portId)).click();
          await workbench.getByTestId(testIds.port(action.connection.to.partId, action.connection.to.portId)).click();
          break;
        case 'set-motor-direction':
          await page.getByRole('combobox', { name: `${action.position} motor`, exact: true }).selectOption(action.spin);
          break;
        case 'motor-test':
        case 'bind-receiver':
          await page.getByRole('button', { name: title, exact: true }).click();
          break;
        case 'test-release':
          await page.getByRole('button', { name: title, exact: true }).click();
          await expect(page.getByText('CH7 moved the simulated latch. Latch check passed.', { exact: true })).toBeVisible();
          break;
        case 'charge':
          await page.getByLabel('LiPo cells').fill(String(action.cells));
          await page.getByLabel('Charge current (A)').fill(String(action.currentA));
          await page.getByRole('button', { name: 'Balance charge', exact: true }).click();
          break;
        case 'power':
          await page.getByTestId(testIds.prePowerCheck).click();
          await expect(page.getByText('Pre-power checks passed.', { exact: true })).toBeVisible();
          await power.click();
          await expect(power).toHaveText('Power off');
          break;
        default:
          throw new Error(`Missing workshop action for ${title}`);
      }
      await expect(issues, title).toHaveCount(0);
    }
    await expect(workbench.getByTestId(testIds.wire)).toHaveCount(build.expectedConnections.length);
  });

  const worker = page.waitForEvent('worker');
  await fly.click();
  const session = await worker;
  const cockpit = page.getByTestId(testIds.cockpit);
  const telemetry = cockpit.getByTestId(testIds.telemetry);
  const arming = cockpit.getByTestId(testIds.armingStatus);
  const release = cockpit.getByRole('button', { name: 'Release training package (CH7)' });
  const releaseStatus = cockpit.getByLabel('Training release status');
  const metric = async (label: string) => Number.parseFloat(await telemetry.getByText(label, { exact: true }).locator('..').locator('dd').innerText());
  await expect(cockpit).toBeVisible();
  await expect.poll(() => metric('Time')).toBeGreaterThan(0);
  await expect.poll(() => metric('Mass')).toBeCloseTo(build.reference.weight.nominal.value * 1000, 1);
  await expect(release).toBeDisabled();
  await expect(arming.getByText('Disarmed', { exact: true })).toBeVisible();
  await cockpit.getByRole('button', { name: 'FPV', exact: true }).click();
  const fpv = cockpit.getByTestId(testIds.fpv);
  await expect(fpv).toHaveAttribute('data-view', 'fpv');
  await expect(fpv.locator('.rf-flight-osd')).toBeVisible();
  await cockpit.getByRole('button', { name: 'Chase', exact: true }).click();
  await cockpit.getByTestId(testIds.arm).click();
  await expect(arming.getByText('Armed', { exact: true })).toBeVisible();

  const throttle = cockpit.getByRole('slider', { name: /throttle/i });
  await throttle.press('Home');
  for (let i = 0; i < 4; i++) await throttle.press('PageUp');
  await expect.poll(() => metric('Altitude')).toBeGreaterThan(0.4);
  await expect(release).toBeEnabled();
  await release.click();
  await expect(releaseStatus).toHaveText(/Package (released|landed)/);
  await expect.poll(() => metric('Mass')).toBeCloseTo(build.reference.weight.nominal.value * 1000 - 100, 1);
  await expect(releaseStatus).toHaveText(/Package landed (on|outside) the practice marker\./);
  await expect(release).toBeDisabled();
  await expect(arming.getByText('Armed', { exact: true })).toBeVisible();

  await throttle.press('Home');
  await cockpit.getByTestId(testIds.arm).click();
  await expect(arming.getByText('Disarmed', { exact: true })).toBeVisible();
  const closed = session.waitForEvent('close');
  await cockpit.getByTestId(testIds.exitFlight).click();
  await closed;
  await expect(workbench).toBeVisible();
  await expect(workbench.locator('[data-occupied="true"]')).toHaveCount(build.mounts.length);
  await verifyBrowser();
});
