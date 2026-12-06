import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env.ROTORFORGE_PREVIEW_PORT ?? 4173);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new RangeError('Invalid Rotorforge preview port.');
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: './tests/e2e',
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] }, testIgnore: /intro-controls\.spec\.ts$/ },
    // Intro controls run once the budgeted workshop checks have finished.
    { name: 'intro-controls', use: { ...devices['Desktop Chrome'] }, testMatch: /intro-controls\.spec\.ts$/, dependencies: ['chromium'] },
  ],
  use: { baseURL },
  webServer: {
    command: `npm run preview -- --host 127.0.0.1 --port ${port} --strictPort`,
    url: baseURL,
  },
});
