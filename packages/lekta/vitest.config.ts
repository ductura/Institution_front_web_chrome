import { defineConfig } from "vitest/config";

// Lektini testovi, nepromijenjeni, kao u Lekti (happy-dom, setup za XML DOM i web storage).
export default defineConfig({
  define: { __DEV_TOOLS__: "true" },
  test: {
    environment: "happy-dom",
    setupFiles: ["./tests/setup/xml-dom.ts", "./tests/setup/web-storage.ts", "./ductura/setup/preuzimanje.ts"],
    include: ["src/**/*.test.ts", "tests/**/*.test.ts", "ductura/**/*.test.ts"],
    exclude: ["**/node_modules/**", "ductura/zamjene/**"], // zamjene su izvor datoteka, ne dodatni testovi
    testTimeout: 30_000,
    // Provjera pravopisa (dict/spell) je nova i nasa: CI trazi >= 95 % pokrivenosti grana.
    coverage: {
      provider: "v8",
      include: ["dict/spell/**"],
      reporter: ["text-summary"],
      thresholds: { branches: 95 },
    },
  },
});
