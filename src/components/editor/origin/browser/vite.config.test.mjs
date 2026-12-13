import { copiedFrontAliases } from "../../../vitest.alias.ts";

// Loopback server for the origin fixture only (Playwright, real Chromium input); the spec serves its page.
export default {
  oxc: { jsx: { runtime: "automatic" } },
  optimizeDeps: { entries: ["src/components/editor/origin/browser/fixture.spec.tsx"] },
  resolve: { alias: copiedFrontAliases },
};
