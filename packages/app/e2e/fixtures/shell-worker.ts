// NF-S-OFFLINE-WEB-1: the specs fake the institution server with page.route, which does not see the requests of a
// page the shell service worker (public/sw.js) controls; Playwright's advice is to block workers when routing (as
// playwright.staging-smoke.config.ts does). The configs spread this into `use`; the worker's own spec
// (offline-ljuska.spec.ts) allows it again and fakes the server on the context too. It lives under e2e/ because it is
// test setup, not app code.
export const BLOCK_SHELL_WORKER = { serviceWorkers: "block" } as const;
