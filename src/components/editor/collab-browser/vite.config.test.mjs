import { copiedFrontAliases } from "../../vitest.alias.ts";

// Loopback server for the simultaneous writing fixture only (Playwright, real Chromium IndexedDB); the spec serves its page.
export default {
  oxc: { jsx: { runtime: "automatic" } },
  optimizeDeps: { entries: ["src/components/editor/collab-browser/fixture.spec.tsx"] },
  resolve: { alias: copiedFrontAliases },
};
