import { defineConfig } from "vitest/config";

// Lektini testovi, nepromijenjeni, kao u Lekti (happy-dom, setup za XML DOM i web storage).
export default defineConfig({
  define: { __DEV_TOOLS__: "true" },
  test: {
    environment: "happy-dom",
    setupFiles: ["./tests/setup/xml-dom.spec.ts", "./tests/setup/web-storage.spec.ts"],
    include: ["src/**/*.test.ts", "tests/**/*.test.ts"],
    testTimeout: 30_000,
  },
});
