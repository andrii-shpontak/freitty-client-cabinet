import { defineConfig, devices } from '@playwright/test';

// The suite drives the real stack: it assumes `pnpm dev` (API :3001, web :5173)
// and the seeded Postgres are already up. It deliberately does NOT start them
// itself — a half-started server produces flaky failures that read like app bugs.
export default defineConfig({
  testDir: './tests',
  outputDir: './test-results',
  // Screenshots are a deliverable of this suite, not just failure debris, so the
  // run is serial and single-worker: parallel pages fight over the shared seed.
  workers: 1,
  fullyParallel: false,
  retries: 0,
  reporter: [['list'], ['html', { open: 'never', outputFolder: './playwright-report' }]],
  use: {
    baseURL: process.env.E2E_WEB_URL ?? 'http://localhost:5173',
    viewport: { width: 1440, height: 900 },
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
