import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * VIZ-POLIR-6 (VIZ-PREGLED-MAIN, P1): the values in a row of facts (pragovi, asistent,
 * predaja-izjava "Vanjski alati") stand in the product font with even digits, not in
 * monospace. Codes, hashes and the fingerprint keep monospace (.mono, CodeField).
 */
const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const rule = (css: string, selector: string) => css.slice(css.indexOf(`${selector} {`)).split("}")[0]!;

describe("VIZ-POLIR-6: row values in the product font", () => {
  const cases: [string, string][] = [
    ["../components/form-parts/form-parts.module.css", ".row dd"],
    ["../submission-step/submission-step.module.css", ".kv b"],
    ["./prototype.css", ".sb-kv b"],
  ];
  for (const [file, selector] of cases) {
    it(`${selector} in ${file.split("/").pop()} uses --ff-ui with tabular digits`, () => {
      const body = rule(read(file), selector);
      expect(body).toMatch(/var\(--ff-ui\)/);
      expect(body).not.toMatch(/--ff-mono/);
      expect(body).toMatch(/font-variant-numeric:\s*tabular-nums/);
    });
  }
});
