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
  it(".body in work-page.module.css is one shrinkable column", () => {
    const css = read("../../../app/src/host/shared/work-page/work-page.module.css");
    expect(rule(css, ".body")).toMatch(/grid-template-columns:\s*minmax\(0,\s*1fr\)/);
    expect(rule(css, ".body > *")).toMatch(/min-width:\s*0/);
  });
  // N-12 now holds its panels in the shared Card: the card is the one shrinkable column (a track with a 0 minimum
  // lets every child shrink), so the guard moves from n12.module.css to Card.module.css.
  it("N-12 sits in the shared Card, and the card is one shrinkable column", () => {
    expect(read("../../../app/src/host/teacher/n12/N12Consultations.tsx")).toMatch(/<Card level=\{2\}/);
    const card = rule(read("../components/Card.module.css"), ".card");
    expect(card).toMatch(/grid-template-columns:\s*minmax\(0,\s*1fr\)/);
    expect(card).toMatch(/min-width:\s*0/);
  });
  it("the table scrolls in its frame and keeps a date on one line", () => {
    const css = read("./table.module.css");
    expect(rule(css, ".scroll")).toMatch(/overflow-x:\s*auto/);
    expect(rule(css, ".table time")).toMatch(/white-space:\s*nowrap/);
  });
});
