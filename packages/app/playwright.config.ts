import { defineConfig, devices } from "@playwright/test";

import { ISSUER } from "./e2e/fixtures/issuer";
import { BLOCK_SHELL_WORKER } from "./e2e/fixtures/shell-worker";

// The host of the institution front on `next start` (#2028 c.6993786629 §1,
// §3.3). The institution server is faked per test with page.route, so no
// request leaves the browser; the port is its own, apart from the root e2e.
const port = 5191;
const ci = Boolean(process.env.CI);
// The fake institution server: nothing listens on port 9. The rewrites read it
// when the app is built (src/rewrites.ts), so the CI step Build sets the same.
const institutionServer = "http://127.0.0.1:9";
const start = `pnpm exec next start --hostname 127.0.0.1 -p ${port}`;
// Local only: E2E_SKIP_BUILD=1 reuses the build already in .next instead of
// building again (about 10 min). CI never reads it: the step Build has built.
const skipBuild = !ci && process.env.E2E_SKIP_BUILD === "1";
export default defineConfig({
  // e2e: the flows; tests/mobile: the 360 px view of the main screens (WEB-1806).
  testDir: ".",
  testMatch: ["e2e/**/*.spec.ts", "tests/mobile/**/*.spec.ts"],
  // The reference report (DAN-1565) is a command of its own, not a test of this run.
  testIgnore: "**/reference-report/**",
  // list also in CI: the log then holds the duration of every test, which the
  // shard timings (scripts/ci/pw-shard-timings.json) are computed from:
  // node scripts/ci/pw-shard-plan.mjs --timings <logs of the app shards>.
  reporter: "list",
  retries: ci ? 1 : 0,
  // Every test has its own browser context and its own page.route fake, and
  // reads fixtures only; `next start` keeps no state between requests. So
  // tests do not share state and run in parallel, also within a file (ZEL-CI-WEB).
  // Three workers leave one of the runner's four cores to `next start`.
  fullyParallel: true,
  workers: ci ? 3 : 1,
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    trace: "retain-on-failure",
    // NF-S-OFFLINE-WEB-1: no shell worker under page.route fakes (e2e/fixtures/shell-worker.ts).
    ...BLOCK_SHELL_WORKER,
    // The first-visit guide of the student home (Guide.tsx) covers the page until it is closed; a spec that is
    // not about it starts as a user who has closed it (the student's, the teacher's and the administrator's, ZAJ-2). Guide.dom.test.ts and FirstVisit.dom.test.ts cover the guides.
    storageState: {
      cookies: [],
      origins: [{ origin: `http://127.0.0.1:${port}`, localStorage: [{ name: "ductura.home.v1", value: JSON.stringify({ intro: "done", "intro-teacher": "done", "intro-admin": "done" }) }] }],
    },
  },
  webServer: {
    // In CI the step Build has built the app (with the same server URL), so
    // the server only starts it; locally the build stays in the command, unless
    // E2E_SKIP_BUILD=1 says the build is current (it must exist, see docs/ci).
    command: ci || skipBuild ? start : `pnpm run build && ${start}`,
    env: { INSTITUTION_SERVER_URL: institutionServer, OIDC_ISSUER: ISSUER },
    url: `http://127.0.0.1:${port}/aplikacija/`,
    reuseExistingServer: !ci,
    // Locally the command builds the app first, which takes longer than the
    // default 60 s; in CI it only starts the built app, so CI keeps 60 s.
    timeout: ci || skipBuild ? 60_000 : 600_000,
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
