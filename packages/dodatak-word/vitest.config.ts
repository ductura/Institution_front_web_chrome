import { defineConfig } from "vitest/config";

// PROC-DODATAK-WORD: the logic and the pane of the add-in, with a fake Office.js (test/lazni-office.ts).
export default defineConfig({
  test: { include: ["test/**/*.test.ts"], environment: "node" },
});
