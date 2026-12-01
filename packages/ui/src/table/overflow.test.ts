import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * VIZ-POLIR-3 (VIZ-PREGLED-MAIN, P1): nothing runs past a panel's right edge. The panel body is
 * one column that may shrink, so a wide table scrolls inside its own frame (Karta podrijetla,
 * Priloženi razgovori at 390 and 1280), and a date in a table cell stays on one line.
 */
const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const rule = (css: string, selector: string) => css.slice(css.indexOf(`${selector} {`)).split("}")[0]!;

describe("VIZ-POLIR-3: content stays inside its panel", () => {
  for (const file of ["../../../app/src/host/teacher/n07/work-page.module.css", "../../../app/src/host/teacher/n12/n12.module.css"]) {
    it(`.body in ${file.split("/").pop()} is one shrinkable column`, () => {
      const css = read(file);
      expect(rule(css, ".body")).toMatch(/grid-template-columns:\s*minmax\(0,\s*1fr\)/);
      expect(rule(css, ".body > *")).toMatch(/min-width:\s*0/);
    });
  }
  it("the table scrolls in its frame and keeps a date on one line", () => {
    const css = read("./table.module.css");
    expect(rule(css, ".scroll")).toMatch(/overflow-x:\s*auto/);
    expect(rule(css, ".table time")).toMatch(/white-space:\s*nowrap/);
  });
});
