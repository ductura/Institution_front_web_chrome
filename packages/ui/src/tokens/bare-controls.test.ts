import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * VIZ-POLIR-5 (VIZ-PREGLED-MAIN, forms): a bare native control looks like .input and a bare
 * fieldset is one glass panel. Zero weight, so a control with its own class keeps its look.
 */
const LAYER = readFileSync(new URL("./prototype.css", import.meta.url), "utf8");
const block = (head: string) => {
  const at = LAYER.indexOf(head);
  if (at === -1) throw new Error(`no rule ${head}`);
  return LAYER.slice(at, LAYER.indexOf("}", at));
};

describe("VIZ-POLIR-5: bare native controls", () => {
  it("styles only controls without a class, at zero weight", () => {
    const head = block(":where(\n  select:not([class]),");
    expect(head).toMatch(/textarea:not\(\[class\]\)/);
    expect(head).toMatch(/input:not\(\[class\]\):not\(\[type="checkbox"\]/);
  });
  it("gives them the field's border, ground and the 44 px target", () => {
    const body = block(":where(\n  select:not([class]),");
    expect(body).toMatch(/min-height:\s*var\(--target\)/);
    expect(body).toMatch(/border:\s*1px solid var\(--field-rule\)/);
    expect(body).toMatch(/background-color:\s*var\(--field\)/);
  });
  it("draws the file picker's button in the product font", () => {
    expect(block(':where(input[type="file"])::file-selector-button')).toMatch(/font:\s*inherit/);
  });
  it("turns a bare fieldset into a glass panel and keeps a nested one plain", () => {
    const panel = block(":where(fieldset:not([class])) {");
    expect(panel).toMatch(/var\(--glass-rim\)/);
    expect(panel).toMatch(/var\(--radius-glass\)/);
    expect(block(":where(fieldset:not([class]) fieldset:not([class])) {")).toMatch(/border:\s*0/);
  });

  it("leaves every select the browser's own arrow, so no form's ground can paint over it", () => {
    const rules = LAYER.replace(/\/\*[\s\S]*?\*\//g, "").split("}").filter((rule) => /select(?![\w-])/.test(rule.split("{")[0]!));
    expect(rules.length).toBeGreaterThan(0);
    expect(rules.filter((rule) => /appearance:|background-image:|background:/.test(rule))).toEqual([]);
  });
});
