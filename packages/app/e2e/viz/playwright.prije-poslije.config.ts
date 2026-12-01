import { defineConfig, devices } from "@playwright/test";

// WEB-PR-SNIMKE: one side of the before/after pass (prijeposlije.pp.ts). The host is already running at VIZ_URL
// (the workflow builds and starts the base and the branch one after the other); STRANA says which it is.
// Not matched by the config of pnpm viz (*.viz.ts), so the two never run each other.
const url = process.env.VIZ_URL;
if (!url) throw new Error("VIZ_URL nije postavljen: pokreni aplikaciju i navedi njezin URL");
export default defineConfig({
  testDir: ".",
  testMatch: "**/*.pp.ts",
  outputDir: "../../test-results/viz-pp",
  workers: 1,
  reporter: "line",
  use: { baseURL: url, ...devices["Desktop Chrome"] },
});
