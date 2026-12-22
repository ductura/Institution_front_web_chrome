import { defineConfig, devices } from '@playwright/test';

import { webOrigin } from './e2e/sistem/stog';
import { partFiles } from './scripts/ci/sistem-dijelovi.mjs';

export default defineConfig({
  testDir: './e2e/sistem',
  // Ovaj sufiks ostavlja sistemske testove izvan postojeće funkcionalne matrice.
  // SISTEM_DIO (npr. "1/3") postavlja sistem.yml za svoj dio; bez njega rade sve datoteke.
  testMatch: partFiles(process.env.SISTEM_DIO),
  globalSetup: './e2e/sistem/stog.ts',
  outputDir: './test-results/sistem',
  workers: 1,
  timeout: 90_000,
  use: { ...devices['Desktop Chrome'], baseURL: webOrigin, trace: 'retain-on-failure' },
});
