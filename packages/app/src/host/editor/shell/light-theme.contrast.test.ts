// Editor dorada, part 2: in the light theme the editor's lines reach 3:1 on the chrome and the sheet, and the sheet's
// edge reaches 3:1 on the canvas. jsdom has no cascade, so the check reads the values from prototype-look.css and
// globals.css and computes the WCAG 2.1 ratio.
import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

const LOOK = readFileSync(new URL("./prototype-look.css", import.meta.url), "utf8");
const GLOBALS = readFileSync(new URL("../../../../../ui/src/tokens/globals.css", import.meta.url), "utf8");

function block(css: string, selector: string): string {
  const start = css.indexOf(`${selector} {`);
  if (start === -1) throw new Error(`no rule for ${selector}`);
  return css.slice(start, css.indexOf("}", start));
}
const token = (body: string, name: string) => {
  const m = new RegExp(`${name}:\\s*(#[0-9a-f]{6})`, "i").exec(body);
  if (!m) throw new Error(`no ${name}`);
  return m[1]!.toLowerCase();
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

const EDITOR = block(LOOK, ':root[data-theme="light"][data-editor-look]:not(:has(#prijava-kartica, #pocetna-naslov))');
const LIGHT = block(GLOBALS, ':root[data-theme="light"]:not(:has(#prijava-kartica, #pocetna-naslov))');
const SHEET_EDGE = /main > \.sheet:not\(:focus-visible\) \{\s*box-shadow: 0 0 0 1px (#[0-9a-f]{6})/i.exec(LOOK)?.[1];

describe("editor light theme: canvas, sheet and lines are told apart", () => {
  const chrome = token(LIGHT, "--chrome");
  const sheet = token(LIGHT, "--sheet");
  const ground = token(EDITOR, "--ground");

  it("darkens only the editor's canvas; the rest of the app keeps the global light ground", () => {
    expect(ground).not.toBe(token(LIGHT, "--ground"));
    expect(contrast(sheet, ground)).toBeGreaterThan(contrast(sheet, token(LIGHT, "--ground")));
  });

  it("lines of bars, panels and cards reach 3:1 on the chrome and the sheet", () => {
    for (const name of ["--rule", "--rule-2"]) {
      expect(contrast(token(EDITOR, name), chrome)).toBeGreaterThanOrEqual(3);
      expect(contrast(token(EDITOR, name), sheet)).toBeGreaterThanOrEqual(3);
    }
  });

  it("the sheet's edge reaches 3:1 on the canvas and on the paper", () => {
    expect(SHEET_EDGE).toBeDefined();
    expect(contrast(SHEET_EDGE!, ground)).toBeGreaterThanOrEqual(3);
    expect(contrast(SHEET_EDGE!, sheet)).toBeGreaterThanOrEqual(3);
  });

  it("muted text keeps 4.5:1 on the chrome and the new canvas", () => {
    for (const name of ["--ink-3", "--ink-muted"]) {
      expect(contrast(token(LIGHT, name), chrome)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(token(LIGHT, name), ground)).toBeGreaterThanOrEqual(4.5);
    }
  });
});
