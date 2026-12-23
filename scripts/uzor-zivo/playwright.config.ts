import { defineConfig, devices } from "@playwright/test";

import { webOrigin } from "../../e2e/sistem/stog";
import { ISSUER } from "../../packages/app/e2e/fixtures/issuer";
import { BLOCK_SHELL_WORKER } from "../../packages/app/e2e/fixtures/shell-worker";

// Pokreće ga cli.mjs. Na stogu stranicu daje edge Preloadera (e2e/sistem), uz lažni API izgradnja packages/app.
const stog = process.env.UZOR_POSLUZITELJ === "stog";
// „strana” su testovi samih mjerenja (pnpm test:uzor-zivo); ne trebaju aplikaciju.
const provjera = process.env.UZOR_PROVJERA ?? "strana";
const port = 5193;
const url = process.env.UZOR_URL;
const start = `pnpm exec next start --hostname 127.0.0.1 -p ${port}`;
export default defineConfig({
  testDir: ".",
  testMatch: `${provjera}.spec.ts`,
  outputDir: "../../test-results/uzor-zivo",
  reporter: provjera === "strana" ? "list" : "./ispis.mjs",
  globalSetup: stog ? "../../e2e/sistem/stog.ts" : undefined,
  fullyParallel: true,
  workers: 2,
  retries: 0,
  timeout: 180_000,
  use: {
    ...devices["Desktop Chrome"], ...BLOCK_SHELL_WORKER,
    baseURL: stog ? webOrigin : url ?? `http://127.0.0.1:${port}`,
    launchOptions: process.env.UZOR_PREGLEDNIK ? { executablePath: process.env.UZOR_PREGLEDNIK } : {},
  },
  webServer: stog || url || provjera === "strana" ? undefined : {
    cwd: "../../packages/app",
    command: process.env.CI || process.env.E2E_SKIP_BUILD === "1" ? start : `pnpm run build && ${start}`,
    env: { INSTITUTION_SERVER_URL: "http://127.0.0.1:9", OIDC_ISSUER: ISSUER },
    url: `http://127.0.0.1:${port}/aplikacija/stanje`,
    timeout: 600_000,
  },
});
