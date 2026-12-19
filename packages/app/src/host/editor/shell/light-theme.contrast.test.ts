// Editor dorada, part 2: in the light theme the editor's lines are the sample paper's, field edges reach 3:1, and the pages
// stand on a darker canvas with nothing drawn along their sides. jsdom has no cascade, so the check reads the values from prototype-look.css and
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
const SAMPLE = readFileSync(new URL("../../../../public/ogledni-rad/theme.css", import.meta.url), "utf8").replaceAll(":root[data-theme=light]{", ":root[data-theme=light] {");
const PAGED = readFileSync(new URL("../paged/Paged.module.css", import.meta.url), "utf8");
const PAGED_SHEET = /main > \.sheet\[data-paged\]:not\(:focus-visible\) \{ box-shadow: (\w+); \}/.exec(LOOK)?.[1];
const GAP_BAND = block(PAGED, ":global(.ductura-page-gap__g)");

describe("editor light theme: canvas, sheet and lines are told apart", () => {
  const chrome = token(LIGHT, "--chrome");
  const sheet = token(LIGHT, "--sheet");
  const ground = token(EDITOR, "--ground");

  it("darkens only the editor's canvas; the rest of the app keeps the global light ground", () => {
    expect(ground).not.toBe(token(LIGHT, "--ground"));
    expect(contrast(sheet, ground)).toBeGreaterThan(contrast(sheet, token(LIGHT, "--ground")));
  });

  // Daniel 19. 12. (replaces "lines reach 3:1"): dividers are the sample paper's light lines, which are decorative
  // (WCAG 1.4.11 does not cover them); the edge of a text field is a control boundary and keeps 3:1.
  it("lines are the sample paper's light lines, and field edges keep 3:1 on the chrome and the sheet", () => {
    const sample = block(SAMPLE, ":root[data-theme=light]");
    expect(token(EDITOR, "--line")).toBe(token(sample, "--line"));
    expect(token(EDITOR, "--line2")).toBe(token(sample, "--line2"));
    expect(EDITOR).toMatch(/--rule:\s*var\(--line2\)/);
    expect(EDITOR).toMatch(/--rule-2:\s*var\(--line\)/);
    expect(EDITOR).not.toMatch(/--field-rule:/);
    const field = token(LIGHT, "--field-rule");
    expect(contrast(field, chrome)).toBeGreaterThanOrEqual(3);
    expect(contrast(field, sheet)).toBeGreaterThanOrEqual(3);
  });

  // Daniel 7. 12. (replaces the check of a 1 px edge): pages like Word's, told apart from the canvas by colour alone,
  // with no edge, shadow or shading along their sides or in the band between them.
  it("the paged sheet has no edge or shadow, and the band between pages is plain canvas", () => {
    expect(PAGED_SHEET).toBe("none");
    expect(GAP_BAND).toMatch(/background: var\(--ground\)/);
    expect(GAP_BAND).not.toMatch(/box-shadow|border/);
    expect(PAGED).not.toMatch(/ductura-page-gap__g\)[^{]*\{[^}]*box-shadow/);
    expect(contrast(sheet, ground)).toBeGreaterThan(1.2);
  });

  it("muted text keeps 4.5:1 on the chrome and the new canvas", () => {
    for (const name of ["--ink-3", "--ink-muted"]) {
      expect(contrast(token(LIGHT, name), chrome)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(token(LIGHT, name), ground)).toBeGreaterThanOrEqual(4.5);
    }
  });
});
