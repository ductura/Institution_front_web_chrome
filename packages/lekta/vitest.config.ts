import { defineConfig } from "vitest/config";

// Testovi koji mjere vlastito vrijeme rade sami, nakon ostalih: uz pune workere isti je rad u CI-ju trajao
// od 1 do 11 s, a Lektin test "patoloski unos" trazi manje od 10 s. Sam test je dio pina i ne mijenja se.
const SAME = ["tests/citation-tools-findings.test.ts"];

// Lektini testovi, nepromijenjeni, kao u Lekti (happy-dom, setup za XML DOM i web storage).
export default defineConfig({
  define: { __DEV_TOOLS__: "true" },
  test: {
    environment: "happy-dom",
    setupFiles: ["./tests/setup/xml-dom.ts", "./tests/setup/web-storage.ts", "./ductura/setup/preuzimanje.ts"],
    testTimeout: 30_000,
    // Svaka testna datoteka je u tocno jednom od dva projekta (`include` je samo u projektima, jer se
    // uz `extends` spaja s korijenskim). Skupina 1 krece tek kad skupina 0 zavrsi.
    projects: [
      {
        extends: true,
        test: {
          name: "lekta",
          include: ["src/**/*.test.ts", "tests/**/*.test.ts", "ductura/**/*.test.ts"],
          // zamjene su izvor datoteka, ne dodatni testovi
          exclude: ["**/node_modules/**", "ductura/zamjene/**", ...SAME],
          sequence: { groupOrder: 0 },
        },
      },
      { extends: true, test: { name: "lekta-same", include: SAME, sequence: { groupOrder: 1 } } },
    ],
    // Provjera pravopisa (dict/spell) je nova i nasa: CI trazi >= 95 % pokrivenosti grana.
    coverage: {
      provider: "v8",
      include: ["dict/spell/**"],
      reporter: ["text-summary"],
      thresholds: { branches: 95 },
    },
  },
});
