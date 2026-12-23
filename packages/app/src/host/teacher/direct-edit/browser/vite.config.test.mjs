import { copiedFrontAliases } from "../../../../../../../src/components/vitest.alias.ts";

// Loopback server for the direct-edit fixture only (Playwright); the spec serves its page and answers its requests.
export default {
  oxc: { jsx: { runtime: "automatic" } },
  optimizeDeps: { entries: ["packages/app/src/host/teacher/direct-edit/browser/fixture.spec.tsx"] },
  resolve: { alias: copiedFrontAliases },
};
