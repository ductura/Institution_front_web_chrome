// SKP-7 kontrast-aktivne-celije: text in the active and selected cells of the sheet grid is 4.5:1 or more on --selected,
// in the light and the dark theme. jsdom has no cascade, so the check reads the real token values from globals.css and
// tokens.css and the colours the grid itself paints (SheetGrid.tsx), then computes the WCAG 2.1 ratio.
import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), "utf8");
const GLOBALS = read("../../../../../ui/src/tokens/globals.css");
const TOKENS = read("../../../../../ui/src/tokens/tokens.css");
const GRID = read("./SheetGrid.tsx");

/** Declarations of the first rule whose selector line is exactly `selector`. */
function rule(selector: string): Map<string, string> {
  const lines = GLOBALS.split("\n");
  const start = lines.findIndex((line) => line.trim() === `${selector} {`);
  if (start === -1) throw new Error(`no rule for ${selector}`);
  const body = lines.slice(start + 1, start + 1 + lines.slice(start + 1).findIndex((l) => l.trim() === "}"));
  const out = new Map<string, string>();
  for (const l of body) {
    const m = /^\s*(--[\w-]+):\s*([^;]+);/.exec(l);
    if (m) out.set(m[1]!, m[2]!.trim().toLowerCase());
  }
  return out;
}

const DARK = rule(":root");
const LIGHT = rule(':root[data-theme="light"]:not(:has(#prijava-kartica, #pocetna-naslov))');
const theme = (light: boolean) => (name: string) => {
  const v = (light ? LIGHT.get(name) : undefined) ?? DARK.get(name);
  if (v === undefined) throw new Error(`no value for ${name}`);
  return v;
};

function contrast(a: string, b: string): number {
  const lum = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * bl!;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

describe("sheet grid: text on the selected cell surface", () => {
  it("paints a selected range with --selected and gives cell text only --ink (inherited) or --color-error", () => {
    expect(GRID).toContain('background: "var(--selected)"');
    expect(TOKENS).toContain("--color-error: var(--error);");
    const colours = [...GRID.matchAll(/color:\s*"var\((--[\w-]+)\)"/g)].map((m) => m[1]);
    expect(new Set(colours)).toEqual(new Set(["--color-error"]));
  });

  for (const [name, light] of [["light", true], ["dark", false]] as const) {
    it(`${name} theme: cell text, formula errors and the active-cell ring reach their minimum on --selected`, () => {
      const v = theme(light);
      const bg = v("--selected");
      expect(contrast(v("--ink"), bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(v("--error"), bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(v("--accent"), bg)).toBeGreaterThanOrEqual(3);
    });
  }
});
