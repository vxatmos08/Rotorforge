import { expect, test } from '@playwright/test';
import type { Page, Route } from '@playwright/test';
import { testIds } from '../../src/contracts';
import { build } from '../../src/data/build1';

// Supabase is mocked at the network layer: these tests never reach a real project.
const supabaseUrl = process.env.VITE_SUPABASE_URL ?? '';
test.skip(!supabaseUrl, 'Cloud saves are not configured for this build (VITE_SUPABASE_URL unset).');
const ref = supabaseUrl ? new URL(supabaseUrl).hostname.split('.')[0] : '';

const placeFrame = build.assemblySteps.find(({ id }) => id === 'place-frame')?.action;

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem('rotorforge.v1')) return;
    const parts = { frame: 'frame-fs5', motor: 'motor-2207', prop: 'prop-5x3', esc: 'esc-45a', fc: 'fc-f7', battery: 'bat-6s-1500', camera: 'cam-digital-fpv', sensors: [] };
    const project = { id: 'lab5', name: '5" Freestyle FPV', category: 'drone', template: 'tpl-fpv5', createdAt: 1, updatedAt: 1, owner: 'guest', members: ['guest'], shareCode: 'LAB005', parts, payloadG: 0, code: null, simRuns: [], notes: '' };
    localStorage.setItem('rotorforge.v1', JSON.stringify({ onboarded: true, projects: [project], currentId: 'lab5', learned: [], labProjectId: 'lab5' }));
  });
});

function fakeSession() {
  const now = Math.floor(Date.now() / 1000);
  const b64 = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const user = { id: '00000000-0000-4000-8000-000000000001', aud: 'authenticated', role: 'authenticated', email: 'pilot@example.com', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() };
  const accessToken = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: user.id, role: 'authenticated', exp: now + 3600, iat: now })}.sig`;
  return { access_token: accessToken, refresh_token: 'refresh', token_type: 'bearer', expires_in: 3600, expires_at: now + 3600, user };
}

async function signIn(page: Page) {
  const session = fakeSession();
  await page.addInitScript(([key, value]) => localStorage.setItem(key, value), [`sb-${ref}-auth-token`, JSON.stringify(session)] as const);
  await page.route('**/auth/v1/**', (route) => route.fulfill({ json: session.user }));
}

const reply = (route: Route, row: object | null) => {
  const single = (route.request().headers().accept ?? '').includes('vnd.pgrst.object');
  return route.fulfill({ status: 200, json: single ? row : row ? [row] : [] });
};

test('guests can request a sign-in link without loading anything else from the cloud', async ({ page }) => {
  let otpBody = '';
  await page.route('**/auth/v1/otp**', (route) => { otpBody = route.request().postData() ?? ''; return route.fulfill({ json: {} }); });
  const rest: string[] = [];
  await page.route('**/rest/v1/**', (route) => { rest.push(route.request().url()); return route.abort(); });
  await page.goto('/#workshop');
  await page.getByTestId('cloud-signin').click();
  await page.getByLabel('Email for a sign-in link').fill('pilot@example.com');
  await page.getByRole('button', { name: 'Send link' }).click();
  await expect(page.getByText(/Check pilot@example.com for a sign-in link/)).toBeVisible();
  expect(otpBody).toContain('pilot@example.com');
  expect(rest).toEqual([]);
});

test('a signed-in user gets newer cloud progress and later changes upload', async ({ page }) => {
  if (!placeFrame) throw new Error('Build 1 has no place-frame step');
  await signIn(page);
  const uploads: unknown[] = [];
  await page.route('**/rest/v1/workshop_saves**', async (route) => {
    if (route.request().method() === 'GET') {
      return reply(route, { log: [placeFrame], updated_at: new Date(Date.now() + 60_000).toISOString() });
    }
    uploads.push(route.request().postDataJSON());
    return reply(route, { updated_at: new Date(Date.now() + 120_000).toISOString() });
  });
  await page.goto('/#workshop');
  const tray = page.getByTestId(testIds.partsTray);
  await expect(page.getByText('Loaded your latest progress from your account.')).toBeVisible({ timeout: 15_000 });
  await expect(tray.getByTestId(testIds.part('frame'))).toHaveAttribute('data-state', 'fitted');
  await expect(page.getByTestId('cloud-status')).toContainText('pilot@example.com');

  await tray.getByTestId(testIds.part('esc')).dragTo(page.getByTestId(testIds.mount('esc')));
  await expect.poll(() => uploads.length, { timeout: 15_000 }).toBeGreaterThan(0);
  const last = uploads.at(-1) as { build_id: string; log: readonly unknown[] };
  expect(last.build_id).toBe(build.id);
  expect(last.log).toHaveLength(2);
  await expect(page.getByTestId('cloud-status')).toHaveAttribute('data-state', 'saved', { timeout: 15_000 });
});
