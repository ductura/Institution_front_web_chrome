import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

const read = (name: string) => readFileSync(new URL(`./${name}`, import.meta.url), "utf8");
const OVERLAY = read("tokens.css");
const GLOBALS = read("globals.css");

/** The declarations of the first rule whose selector is exactly `selector`. */
function rule(css: string, selector: string): string {
  const lines = css.split("\n");
  const start = lines.findIndex((line) => line.trim() === `${selector} {`);
  if (start === -1) throw new Error(`no rule for ${selector}`);
  const rest = lines.slice(start + 1);
  return rest.slice(0, rest.findIndex((line) => line.trim() === "}")).join("\n");
}

function token(block: string, name: string): string {
  const line = block.split("\n").find((l) => l.trim().startsWith(`${name}:`));
  if (!line) throw new Error(`no ${name}`);
  return line.slice(line.indexOf(":") + 1).replace(";", "").trim().toLowerCase();
}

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

describe("tokens.css: the published entry point over the ported globals.css", () => {
  it("loads the ported tokens first, so local rules win", () => {
    expect(OVERLAY.trimStart().replace(/\/\*[\s\S]*?\*\/\s*/, "").startsWith('@import "./globals.css";')).toBe(true);
  });

  it("each sheet carries its own error text, so a dark shell never puts light error text on the paper", () => {
    for (const selector of [".sheet", '.sheet[data-sheet-theme="light"]']) {
      const error = token(rule(OVERLAY, selector), "--error");
      const sheet = rule(GLOBALS, selector);
      expect(contrast(error, token(sheet, "--sheet"))).toBeGreaterThanOrEqual(4.5);
      expect(contrast(error, token(sheet, "--error-soft"))).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("--danger and --color-error are aliases of --error on every element, with no value of their own (WEB-DIZ-S-ZAJEDNICKO)", () => {
    const alias = rule(OVERLAY, ":where(*, *::before, *::after)");
    expect(token(alias, "--danger")).toBe("var(--error)");
    expect(token(alias, "--color-error")).toBe("var(--error)");
    // The ported tokens do not define them, so the alias is the only source.
    expect(GLOBALS).not.toMatch(/--danger:|--color-error:/);
  });
});

describe("tokens.css: the focus ring is a thin neutral line (no gold frame)", () => {
  it("takes the ring colour from ink-2 at 2 px width and 2 px offset", () => {
    const root = rule(OVERLAY, ":root");
    expect(token(root, "--focus-ring")).toBe("var(--ink-2)");
    expect(token(root, "--focus-width")).toBe("2px");
    expect(token(root, "--focus-offset")).toBe("2px");
    expect(OVERLAY).toMatch(/:focus-visible \{\s*outline: var\(--focus-width\) solid var\(--focus-ring\);/);
    expect(OVERLAY).not.toMatch(/:focus-visible \{\s*outline:[^;]*var\(--accent\)/);
  });

  it("keeps a thin neutral focus line on the writing surface, never gold", () => {
    expect(OVERLAY).toMatch(/\.editor-surface \.ProseMirror:focus-visible \{\s*outline: var\(--focus-width\) solid var\(--focus-ring\);/);
  });

  it("keeps the ring colour (ink-2) at 3:1 on its surfaces in the dark and the light theme", () => {
    const themes = [
      [rule(GLOBALS, ":root")],
      [rule(GLOBALS, ':root[data-theme="light"]:not(:has(#prijava-kartica, #pocetna-naslov))')],
    ];
    for (const [block] of themes) {
      const ink2 = token(block!, "--ink-2");
      for (const surface of ["--ground", "--chrome", "--card"]) {
        expect(contrast(ink2, token(block!, surface)), `${surface}`).toBeGreaterThanOrEqual(3);
      }
    }
  });
});

describe("tokens.css: the main button is graphite in the light theme only (DIZ-GUMB-SVIJETLA)", () => {
  const LIGHT = ':root[data-theme="light"]:not([data-editor-look])';
  const NAMES = ["--action", "--action-ink", "--action-hover", "--action-glow"];
  const action = rule(OVERLAY, LIGHT);
  const shell = rule(GLOBALS, ':root[data-theme="light"]:not(:has(#prijava-kartica, #pocetna-naslov))');
  const button = readFileSync(new URL("../components/Button.module.css", import.meta.url), "utf8");

  it("keeps its text at 4.5:1 at rest and on hover, and the button at 3:1 on every light surface", () => {
    for (const fill of ["--action", "--action-hover"]) {
      expect(contrast(token(action, "--action-ink"), token(action, fill))).toBeGreaterThanOrEqual(4.5);
      for (const surface of ["--ground", "--chrome", "--sheet", "--card", "--well"]) {
        expect(contrast(token(action, fill), token(shell, surface))).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it("sets it nowhere else, so the dark theme falls back to gold, and leaves --accent alone", () => {
    expect(GLOBALS + read("prototype.css")).not.toMatch(/--action[a-z-]*:/);
    expect(OVERLAY.match(/--action:/g)).toHaveLength(2);
    expect(action).not.toContain("--accent");
  });

  it("gives the gold back in the editor's look and on a dark sheet in the light shell", () => {
    const reset = rule(OVERLAY, '.sheet:not([data-sheet-theme="light"])');
    for (const name of NAMES) expect([name, token(reset, name)]).toEqual([name, "initial"]);
    expect(OVERLAY).toMatch(/\[data-editor-look\],\r?\n\.sheet:not\(\[data-sheet-theme="light"\]\) \{/);
  });

  it("paints both shared buttons, always with the gold as the fallback", () => {
    for (const css of [button, read("prototype.css")]) {
      expect(css).toContain("background: var(--action, var(--accent));");
      expect(css).toContain("background: var(--action-hover, var(--accent-hover));");
      expect(css).toContain("var(--action-ink, var(--accent-ink))");
    }
  });
});
