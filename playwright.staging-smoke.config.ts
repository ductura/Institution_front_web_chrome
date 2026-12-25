import { defineConfig, devices } from '@playwright/test';

import { stagingOrigin } from './e2e/staging-smoke/write-policy.mjs';

// STG-SMOKE: the read-only smoke of the staging (workflow staging-smoke.yml,
// by hand only). The suffix .smoke.ts keeps it out of every other Playwright
// pass: the root config takes *.spec/*.test files, the system pass *.sistem.ts.
// The run's logs are public, so it keeps no trace, screenshot or video.
export default defineConfig({
  testDir: './e2e/staging-smoke',
  testMatch: '**/*.smoke.ts',
  outputDir: './test-results/staging-smoke',
  workers: 1,
  fullyParallel: false,
  retries: 0,
  forbidOnly: true,
  timeout: 180_000,
  reporter: [['list']],
  use: {
    ...devices['Desktop Chrome'],
    baseURL: stagingOrigin(process.env.STAGING_URL),
    serviceWorkers: 'block',
    // Vercel adds its toolbar to a preview deployment; the app's CSP blocks it and each page would report that.
    // With this header Vercel leaves it out (vercel.com/docs/vercel-toolbar/managing-toolbar).
    extraHTTPHeaders: { 'x-vercel-skip-toolbar': '1' },
    trace: 'off',
    screenshot: 'off',
    video: 'off',
  },
});
