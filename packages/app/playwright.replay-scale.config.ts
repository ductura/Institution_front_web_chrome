import { defineConfig } from "@playwright/test";
import app from "./playwright.config";

// Opt-in from packages/app: pnpm exec playwright test -c playwright.replay-scale.config.ts
// Only synthetic data and mocked API responses. Keep this out of the regular CI shards.
export default defineConfig({
  ...app,
  testMatch: "e2e/replay-thesis-scale.stress.ts",
  outputDir: "test-results/replay-scale",
  workers: 1,
  retries: 0,
});
