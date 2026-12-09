import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { testIds } from '../../src/contracts';
import { build } from '../../src/data/build1';

// The Flight lab starts with an empty bench; put the 5-inch starter on it so these tests reach the workshop directly.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem('rotorforge.v1')) return;
    const parts = { frame: 'frame-fs5', motor: 'motor-2207', prop: 'prop-5x3', esc: 'esc-45a', fc: 'fc-f7', battery: 'bat-6s-1500', camera: 'cam-digital-fpv', sensors: [] };
    const project = { id: 'lab5', name: '5" Freestyle FPV', category: 'drone', template: 'tpl-fpv5', createdAt: 1, updatedAt: 1, owner: 'guest', members: ['guest'], shareCode: 'LAB005', parts, payloadG: 0, code: null, simRuns: [], notes: '' };
    localStorage.setItem('rotorforge.v1', JSON.stringify({ onboarded: true, projects: [project], currentId: 'lab5', learned: [], labProjectId: 'lab5' }));
  });
});


const integratedBudget = { drawCalls: 320, triangles: 60_000 };
const prohibitedAsset = /\.(avif|bmp|gif|ico|jpe?g|png|svg|tiff?|webp|bin|dae|fbx|glb|gltf|obj|ply|stl|usd[az]?)$/i;
const currency = /[$₹€£¥₩₽]\s*\d|\b(?:USD|INR|EUR|GBP|JPY|CAD|AUD|CNY)\s*\d|\d\s*(?:USD|INR|EUR|GBP|JPY|CAD|AUD|CNY)\b/i;

test('workshop renders every catalog part and bench item within the viewer budget', async ({ page }) => {
  test.setTimeout(60_000);
  const errors: string[] = [];
  const assets: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  page.on('response', (response) => {
    const url = new URL(response.url());
    if (response.ok() && (prohibitedAsset.test(url.pathname) || response.headers()['content-type']?.startsWith('image/'))) {
      assets.push(url.pathname);
    }
  });

  await page.goto('/#workshop');
  const viewer = page.getByTestId(testIds.viewer);
  await expect(viewer).toBeVisible();
  await expect(viewer.locator('canvas')).toBeVisible();
  await expect(page.getByTestId(testIds.fps)).toBeVisible();
  const details = page.getByTestId(testIds.partDetails);
  for (const part of build.parts) {
    await page.getByTestId(testIds.part(part.id)).click();
    await expect(details).toContainText(part.name);
    await expect(details).toContainText(part.function);
    await expect(details).toContainText(part.connections);
  }

  for (const [attribute, maximum] of [['data-draw-calls', integratedBudget.drawCalls], ['data-triangles', integratedBudget.triangles]] as const) {
    await expect(viewer).toHaveAttribute(attribute, /^[1-9]\d*$/);
    expect(Number(await viewer.getAttribute(attribute)), attribute).toBeLessThanOrEqual(maximum);
  }
  expect((await page.locator('body').innerText())).not.toMatch(currency);
  expect(assets).toEqual([]);
  expect(errors).toEqual([]);
});

test('comparison shows Build 1 values derived from data and opens its workshop', async ({ page }) => {
  await page.goto('/#workshop');
  const comparison = page.getByTestId(testIds.comparison);
  if (!await comparison.isVisible()) await page.getByRole('button', { name: /compare|comparison/i }).click();
  const row = comparison.getByTestId(testIds.comparisonRow(build.id));
  await expect(row).toBeVisible();
  for (const value of [build.sizeClass, ...Object.values(build.comparison)]) await expect(row).toContainText(value);

  const cells = (await row.getByRole('cell').allTextContents()).map((value) => value.trim().replaceAll(',', ''));
  function numberInCell(pattern: RegExp): readonly [number, string] {
    for (const cell of cells) {
      const match = pattern.exec(cell);
      if (match?.[1]) return [Number(match[1]), match[2] ?? ''];
    }
    throw new Error(`Comparison cells are missing a measurement matching ${pattern}`);
  }

  const motor = build.parts.find((part) => part.details.kind === 'motor');
  if (motor?.details.kind !== 'motor') throw new Error('Missing Build 1 motor data');
  const [kv] = numberInCell(/^(\d+(?:\.\d+)?)\s*KV$/i);
  expect(kv).toBe(motor.details.spec.kvRpmPerV.value);
  const [wheelbase, wheelbaseUnit] = numberInCell(/^(\d+(?:\.\d+)?)\s*(mm|cm|m)$/i);
  expect(wheelbase / (wheelbaseUnit.toLowerCase() === 'mm' ? 1000 : wheelbaseUnit.toLowerCase() === 'cm' ? 100 : 1)).toBeCloseTo(build.wheelbaseM.value, 3);
  const [mass, massUnit] = numberInCell(/^(\d+(?:\.\d+)?)\s*(kg|g)$/i);
  expect(mass / (massUnit.toLowerCase() === 'g' ? 1000 : 1)).toBeCloseTo(build.reference.weight.nominal.value, 2);
  const [ratio] = numberInCell(/^(\d+(?:\.\d+)?)\s*[×x]$/i);
  expect(ratio).toBeCloseTo(build.reference.thrust.nominal.value / (9.80665 * build.reference.weight.nominal.value), 1);
  const [current] = numberInCell(/^(\d+(?:\.\d+)?)\s*A$/i);
  expect(current).toBeCloseTo(build.reference.hoverCurrent.nominal.value, 1);
  const [duration, durationUnit] = numberInCell(/^(\d+(?:\.\d+)?)\s*(s|min)$/i);
  expect(duration * (durationUnit.toLowerCase() === 'min' ? 60 : 1)).toBeCloseTo(build.reference.flightTime.nominal.value, 0);

  await row.click();
  await expect(page.getByTestId(testIds.viewer)).toBeVisible();
  await expect(page.getByTestId(testIds.workbench)).toBeVisible();
});

test('dragging a part to its mount and selecting two pins adds a wire', async ({ page }) => {
  await page.goto('/#workshop');
  const workspace = page.getByTestId(testIds.workbench);
  await expect(workspace).toBeVisible();
  for (const part of ['frame', 'esc', 'battery', 'wiring']) {
    await page.getByTestId(testIds.partsTray).getByTestId(testIds.part(part)).dragTo(page.getByTestId(testIds.mount(part)));
  }
  const wires = page.getByTestId(testIds.wire);
  await expect(wires).toHaveCount(0);
  await page.getByTestId(testIds.port('battery', 'xt60-positive')).click();
  await page.getByTestId(testIds.port('esc', 'vbat')).click();
  await expect(wires).toHaveCount(1);
});

test('workshop progress survives a reload and Start over clears it', async ({ page }) => {
  await page.goto('/#workshop');
  const tray = page.getByTestId(testIds.partsTray);
  await expect(page.getByTestId(testIds.workbench)).toBeVisible();
  for (const part of ['frame', 'esc', 'battery', 'wiring']) await tray.getByTestId(testIds.part(part)).dragTo(page.getByTestId(testIds.mount(part)));
  await page.getByTestId(testIds.port('battery', 'xt60-positive')).click();
  await page.getByTestId(testIds.port('esc', 'vbat')).click();
  await expect(page.getByTestId(testIds.wire)).toHaveCount(1);

  await page.reload();
  await expect(page.getByTestId(testIds.workbench)).toBeVisible();
  for (const part of ['frame', 'esc', 'battery', 'wiring']) await expect(tray.getByTestId(testIds.part(part))).toHaveAttribute('data-state', 'fitted');
  await expect(page.getByTestId(testIds.wire)).toHaveCount(1);
  await expect(page.getByText(/Picked up where you left off/)).toBeVisible();

  page.once('dialog', (dialog) => void dialog.accept());
  await page.getByTestId('workshop-reset').click();
  await expect(tray.getByTestId(testIds.part('frame'))).not.toHaveAttribute('data-state', 'fitted');
  await page.reload();
  await expect(page.getByTestId(testIds.workbench)).toBeVisible();
  await expect(tray.getByTestId(testIds.part('frame'))).not.toHaveAttribute('data-state', 'fitted');
  await expect(page.getByTestId('workshop-reset')).toHaveCount(0);
});

test('a guided build flies in the worker-backed cockpit and returns to its retained workshop', async ({ page }) => {
  test.setTimeout(150_000);
  page.setDefaultTimeout(12_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto('/#workshop');
  const tray = page.getByTestId(testIds.partsTray);
  const workbench = page.getByTestId(testIds.workbench);
  const wires = workbench.getByTestId(testIds.wire);
  const fly = page.getByTestId(testIds.fly);
  const power = page.getByTestId(testIds.power);
  await expect(fly).toBeDisabled();

  await test.step('complete the catalog build using workshop controls', async () => {
    for (const { action, title } of build.assemblySteps) {
      switch (action.type) {
        case 'place':
          await tray.getByTestId(testIds.part(action.placement.partId)).click();
          await workbench.getByTestId(testIds.mount(action.placement.mountId)).click();
          break;
        case 'connect': {
          const { from, to } = action.connection;
          await workbench.getByTestId(testIds.port(from.partId, from.portId)).click();
          await workbench.getByTestId(testIds.port(to.partId, to.portId)).click();
          break;
        }
        case 'set-motor-direction':
          await page.getByRole('combobox', { name: `${action.position} motor`, exact: true }).selectOption(action.spin);
          break;
        case 'motor-test':
        case 'bind-receiver':
          await page.getByRole('button', { name: title, exact: true }).click();
          break;
        case 'set-video-channel':
          await page.getByLabel('VTX channel').fill(action.vtxChannel);
          await page.getByLabel('Goggle channel').fill(action.goggleChannel);
          await page.getByRole('button', { name: 'Check video', exact: true }).click();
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
          throw new Error(`No workshop action for Build 1 step: ${title}`);
      }
      await expect(page.getByTestId(testIds.assemblyIssue).and(page.locator('[data-severity="error"]')), title).toHaveCount(0);
    }
    await expect(wires).toHaveCount(build.expectedConnections.length);
  });

  const cockpit = page.getByTestId(testIds.cockpit);
  const telemetry = cockpit.getByTestId(testIds.telemetry);
  const arming = cockpit.getByTestId(testIds.armingStatus);
  const metric = async (label: string) => Number.parseFloat(await telemetry.getByText(label, { exact: true }).locator('..').locator('dd').innerText());
  const firstWorker = page.waitForEvent('worker');
  await fly.click();
  const worker = await firstWorker;
  await expect(cockpit).toBeVisible();
  await expect(workbench).toBeHidden();
  await expect.poll(() => metric('Time')).toBeGreaterThan(0);
  await expect.poll(() => metric('Pack')).toBeGreaterThan(20);
  await expect(arming.getByText('Disarmed', { exact: true })).toBeVisible();
  await cockpit.getByTestId(testIds.flightMode).selectOption('angle');
  await cockpit.getByTestId(testIds.arm).click();
  await expect(arming.getByText('Armed', { exact: true })).toBeVisible();

  const throttle = cockpit.getByRole('slider', { name: /throttle/i });
  await throttle.press('Home');
  for (let i = 0; i < 4; i += 1) await throttle.press('PageUp');
  await expect.poll(async () => Number(await throttle.inputValue())).toBeCloseTo(0.4, 1);
  await expect.poll(() => metric('Altitude'), { timeout: 10_000 }).toBeGreaterThan(0.35);
  await throttle.press('Home');
  await cockpit.getByTestId(testIds.arm).click();
  await expect(arming.getByText('Disarmed', { exact: true })).toBeVisible();

  const workerClosed = worker.waitForEvent('close');
  await cockpit.getByTestId(testIds.exitFlight).click();
  await workerClosed;
  await expect(workbench).toBeVisible();
  await expect(cockpit).toHaveCount(0);
  await expect(power).toHaveText('Power off');
  await expect(wires).toHaveCount(build.expectedConnections.length);
  await expect(workbench.locator('[data-occupied="true"]')).toHaveCount(build.mounts.length);

  const secondWorker = page.waitForEvent('worker');
  await fly.click();
  expect(await secondWorker).not.toBe(worker);
  await expect(arming.getByText('Disarmed', { exact: true })).toBeVisible();
  await expect.poll(() => metric('Time')).toBeGreaterThan(0);
  expect(await metric('Altitude')).toBeLessThan(0.1);
  expect(errors).toEqual([]);
});

async function openQuiz(page: Page) {
  await page.goto('/#workshop');
  const prompt = page.getByTestId(testIds.quizPrompt);
  if (!await prompt.isVisible()) await page.getByRole('button', { name: /find the part|quiz/i }).click();
  await expect(prompt).toHaveAttribute('data-part-id', /\S+/);
  const id = await prompt.getAttribute('data-part-id');
  const correctPart = build.parts.find((part) => part.id === id);
  const wrongPart = build.parts.find((part) => part.id !== id);
  if (!correctPart || !wrongPart) throw new Error(`Invalid Build 1 quiz target ${id}`);
  const score = page.getByTestId(testIds.quizScore);
  await expect(score).toBeVisible();
  return { prompt, correctPart, wrongPart, score };
}

test('the quiz scores an unassisted first answer', async ({ page }) => {
  const { correctPart, score } = await openQuiz(page);
  await expect(score).toHaveText(/^\D*0\b/);
  await page.getByTestId(testIds.part(correctPart.id)).click();
  await expect(score).toHaveText(/^\D*1\b/);
});

test('quiz hints, second attempts and skips earn no point', async ({ page }) => {
  {
    const { correctPart, score } = await openQuiz(page);
    await page.getByTestId(testIds.quizHint).click();
    await page.getByTestId(testIds.part(correctPart.id)).click();
    await expect(score).toHaveText(/^\D*0\b/);
  }
  {
    const { prompt, correctPart, wrongPart, score } = await openQuiz(page);
    await page.getByTestId(testIds.part(wrongPart.id)).click();
    await expect(prompt).toHaveAttribute('data-part-id', correctPart.id);
    await page.getByTestId(testIds.part(correctPart.id)).click();
    await expect(score).toHaveText(/^\D*0\b/);
  }
  {
    const { prompt, correctPart, score } = await openQuiz(page);
    await page.getByTestId(testIds.quizSkip).click();
    await expect(prompt).not.toHaveAttribute('data-part-id', correctPart.id);
    await expect(score).toHaveText(/^\D*0\b/);
  }
});
