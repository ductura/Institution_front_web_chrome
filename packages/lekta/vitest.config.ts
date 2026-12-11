import { defineConfig } from "vitest/config";

// Lektini testovi, nepromijenjeni, kao u Lekti (happy-dom, setup za XML DOM i web storage).
export default defineConfig({
  define: { __DEV_TOOLS__: "true" },
  test: {
    environment: "happy-dom",
    setupFiles: ["./tests/setup/xml-dom.ts", "./tests/setup/web-storage.ts", "./ductura/setup/preuzimanje.ts"],
    include: ["src/**/*.test.ts", "tests/**/*.test.ts", "ductura/**/*.test.ts"],
    testTimeout: 30_000,
  },
});
