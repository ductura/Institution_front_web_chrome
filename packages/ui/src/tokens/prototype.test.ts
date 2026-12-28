import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

// The prototype parity layer (VIZ-0): docs/prototip/ (Ductura_student.html,
// Ductura_nastavnik.html, editor/editor.css; INVENTAR-editor.md §1.5–1.8).
const read = (name: string) => readFileSync(new URL(`./${name}`, import.meta.url), "utf8");
const ENTRY = read("tokens.css");
const LAYER = read("prototype.css");
const GLOBALS = read("globals.css");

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

const DARK = ":root";
const LIGHT = ':root[data-theme="light"]:not(:has(#prijava-kartica, #pocetna-naslov))';

describe("prototype.css: the prototype parity layer over globals.css", () => {
  it("loads after the ported tokens, so its rules win", () => {
    const imports = ENTRY.split("\n").filter((line) => line.startsWith("@import"));
    expect(imports).toEqual(['@import "./globals.css";', '@import "./warm-paper.css";', '@import "./prototype.css";', '@import "../styles/prototip-raspored.css";']);
  });

  it("has the four origin colours of editor v0.27 in both themes, as marks (3:1 on the ground)", () => {
    const pairs = { "--p-typed": ["#9bbf9a", "#4f7d4e"], "--p-ai": ["#d9a26a", "#a8642a"], "--p-match": ["#d7c069", "#8a7420"], "--p-imp": ["#b7a4d6", "#6d55a3"] };
    for (const [name, [dark, light]] of Object.entries(pairs)) {
      expect(token(rule(LAYER, DARK), name)).toBe(dark);
      expect(token(rule(LAYER, LIGHT), name)).toBe(light);
      expect(contrast(dark!, token(rule(GLOBALS, DARK), "--ground"))).toBeGreaterThanOrEqual(3);
      expect(contrast(light!, token(rule(GLOBALS, LIGHT), "--ground"))).toBeGreaterThanOrEqual(3);
    }
  });

  it("names the prototype's measures: 13.5 px body, 12.5 px meta, 44 px targets, 64 px rail, 10 px cards", () => {
    const root = rule(LAYER, DARK);
    expect(token(root, "--fs-ui")).toBe("13.5px");
    expect(token(root, "--fs-sm")).toBe("12.5px");
    expect(token(root, "--target")).toBe("44px");
    expect(token(root, "--target-dense")).toBe("32px");
    expect(token(root, "--side-w")).toBe("64px");
    expect(token(root, "--radius-card")).toBe("10px");
  });

  it("keeps the package's 4 px spacing steps that pages already use", () => {
    const root = rule(LAYER, DARK);
    expect(["--space-1", "--space-2", "--space-3", "--space-4"].map((name) => token(root, name))).toEqual(["4px", "8px", "12px", "16px"]);
  });

  it("gives every role one page frame (VIZ-POLIR-1) and the teacher its own error mark", () => {
    const root = rule(LAYER, DARK);
    const teacher = rule(LAYER, '[data-shell-role="teacher"]');
    expect([token(root, "--main-w"), token(root, "--main-narrow-w"), token(root, "--main-pad-top")]).toEqual(["880px", "640px", "32px"]);
    expect(teacher).not.toMatch(/--main-(w|narrow-w|pad-top|gap):/);
    expect([token(root, "--dialog-w"), token(teacher, "--dialog-w")]).toEqual(["480px", "520px"]);
    expect(token(teacher, "--field-invalid")).toBe("var(--warn)");
    expect(token(teacher, "--err-ink")).toBe("currentcolor");
    // Undefined at the root, so the sheet's own --error is used there (resolved where it is used).
    expect(root).not.toMatch(/--err-ink:|--field-invalid:/);
  });

  it("writes the prototype's shared classes with the prototype's names", () => {
    for (const selector of [".btn", ".btn.secondary", ".btn.ghost", ".btn.small", ".btn.dense", ".input", ".field", ".err", ".card", ".item,", ".panel", ".tag", ".skel", ".tbl", ".acts", ".pagehead"]) {
      expect(LAYER.split("\n").some((line) => line === `${selector} {` || line === selector)).toBe(true);
    }
  });
});

// VIZ-STAKLO-1 (glass 1/5): the glass tokens of dizajn/staklo 341dd2b and the
// Figma collection "Ductura staklo", light theme; no surface uses them yet.
describe("prototype.css: glass tokens (VIZ-STAKLO-1)", () => {
  const hex = (value: string) => [1, 3, 5].map((i) => parseInt(value.slice(i, i + 2), 16) / 255);
  const toHex = (rgb: number[]) => `#${rgb.map((c) => Math.round(c * 255).toString(16).padStart(2, "0")).join("")}`;
  const over = (top: number[], alpha: number, under: number[]) => top.map((c, i) => c * alpha + under[i]! * (1 - alpha));
  const alphaOf = (value: string) => parseInt(value.slice(7, 9), 16) / 255;
  const percent = (mix: string) => Number(/(\d+)%/.exec(mix)![1]) / 100;
  const base = (mix: string) => /var\((--[a-z-]+)\)/.exec(mix)![1]!;
  const stops = (fill: string) => fill.match(/#[0-9a-f]{8}/g)!;

  it("holds every glass token at the root, the light theme overriding the fill, rim, sheen and float", () => {
    const root = rule(LAYER, DARK);
    const light = rule(LAYER, LIGHT);
    for (const name of ["--glass-fill", "--glass-rim", "--glass-sheen", "--glass-blur", "--glass-scrim-blur", "--glass-float",
      "--glass-bar", "--glass-panel", "--glass-raised", "--glass-card", "--radius-glass"]) expect(token(root, name)).toBeTruthy();
    // Look A (Daniel 26. 12. 2026.): one calm ground, so both themes lay nothing on it and no other rule brings the light fields back.
    for (const theme of [root, light]) expect(token(theme, "--ambient")).toBe("linear-gradient(transparent, transparent)");
    expect(LAYER.match(/--ambient:[^;]*;/g)!.filter((line) => /radial-gradient|#/.test(line))).toEqual([]);
    expect(token(root, "--radius-glass")).toBe("14px");
    expect(token(root, "--glass-blur")).toBe("blur(22px) saturate(165%)");
    expect(token(light, "--glass-fill")).toBe("linear-gradient(180deg, #ffffff66, #ffffff26)");
    expect(token(light, "--glass-rim")).toBe("#2424221c");
    expect(token(light, "--glass-sheen")).toBe("inset 0 1px 0 #ffffffb3, inset 0 -1px 0 #2424220a");
    expect(token(light, "--glass-float")).toBe("0 40px 80px -40px #24242247");
  });

  it("gives the dialog its paper glass in the light theme and an opaque ground without transparency or with more contrast", () => {
    const light = rule(LAYER, LIGHT);
    expect(token(light, "--dialog-ground")).toBe("var(--raised)");
    for (const name of ["fill", "rim", "sheen"]) expect(token(light, `--dialog-${name}`)).toBe(`var(--glass-${name})`);
    expect(token(light, "--dialog-base")).toBe("var(--glass-raised)");
    expect(LAYER.match(/--dialog-base: var\(--dialog-ground\);\n\s+--dialog-fill: linear-gradient\(transparent, transparent\);/g)).toHaveLength(2);
  });

  it("keeps bars and floating surfaces 88 % of their colour, cards and panels on the ground only clearer", () => {
    const root = rule(LAYER, DARK);
    expect(["--glass-bar", "--glass-raised", "--glass-panel", "--glass-card"].map((name) => percent(token(root, name)))).toEqual([0.88, 0.88, 0.78, 0.76]);
    expect(["--glass-bar", "--glass-panel", "--glass-raised", "--glass-card"].map((name) => base(token(root, name))))
      .toEqual(["--chrome", "--chrome", "--raised", "--card"]);
  });

  it("keeps --ink-3 at 4.5:1 or more on a light bar or floating surface over the white sheet and over graphite", () => {
    const root = rule(LAYER, DARK);
    const light = rule(LAYER, LIGHT);
    const palette = rule(GLOBALS, LIGHT);
    const ink = token(palette, "--ink-3");
    for (const name of ["--glass-bar", "--glass-raised"]) {
      const mix = token(root, name);
      for (const behind of ["#ffffff", "#242422", "#000000"]) {
        for (const stop of stops(token(light, "--glass-fill"))) {
          const surface = over([1, 1, 1], alphaOf(stop), over(hex(token(palette, base(mix))), percent(mix), hex(behind)));
          expect([name, behind, stop, contrast(ink, toHex(surface)) >= 4.5]).toEqual([name, behind, stop, true]);
        }
      }
    }
  });

  // VIZ-STAKLO 2/5 (Ductus#2059 c.7248608381; pregled/alati/kontrast-staklo.mjs): the worst case of a bar is the dark bar
  // over the white sheet (.sheet[data-sheet-theme="light"], #fcfbf8, also in the dark theme), under the top stop of the fill.
  it("keeps --ink-3 at 4.5:1 and --field-rule at 3:1 on the dark bar over the white sheet", () => {
    const root = rule(LAYER, DARK);
    const palette = rule(GLOBALS, DARK);
    const sheet = token(rule(GLOBALS, '.sheet[data-sheet-theme="light"]'), "--sheet");
    expect(sheet).toBe("#fcfbf8");
    const mix = token(root, "--glass-bar");
    const top = stops(token(root, "--glass-fill"))[0]!;
    const surface = toHex(over([1, 1, 1], alphaOf(top), over(hex(token(palette, base(mix))), percent(mix), hex(sheet))));
    expect(contrast(token(palette, "--ink-3"), surface)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(token(palette, "--field-rule"), surface)).toBeGreaterThanOrEqual(3);
    expect(contrast(token(palette, "--ink-3"), surface)).toBeCloseTo(4.79, 1);
  });

  it("makes every glass base opaque and drops the blur and ambient under reduced transparency", () => {
    const block = LAYER.slice(LAYER.indexOf("@media (prefers-reduced-transparency: reduce)"));
    expect(block).not.toBe(LAYER);
    const inner = block.slice(0, block.indexOf("\n}\n"));
    for (const [name, value] of Object.entries({ "--glass-blur": "none", "--glass-scrim-blur": "none", "--glass-bar": "var(--chrome)",
      "--glass-panel": "var(--chrome)", "--glass-raised": "var(--raised)", "--glass-card": "var(--card)" })) {
      expect(inner).toContain(`${name}: ${value};`);
    }
    expect(inner).toContain("--ambient: linear-gradient(transparent, transparent);");
  });

  it("density by role (3C): airy tokens in :root, compact for every staff role", () => {
    const root = rule(LAYER, DARK);
    expect(token(root, "--dens-gap")).toBe("var(--space-6)");
    expect(token(root, "--dens-text")).toBe("var(--fs-ui)");
    expect(token(root, "--dens-row")).toBe("var(--space-9)");
    // The row may shrink to 40 px, interactive targets may not.
    expect(token(root, "--target")).toBe("44px");
    const m = /(\.page\[data-role\][^{]*)\{([^}]*)\}/.exec(LAYER.slice(LAYER.indexOf("Density by role (decision 3C): only")));
    expect(m).not.toBeNull();
    expect(token(m![2]!, "--dens-gap")).toBe("var(--space-3)");
    expect(token(m![2]!, "--dens-text")).toBe("var(--fs-ui)");
    expect(token(m![2]!, "--dens-row")).toBe("40px");
  });

  it("leaves globals.css without glass and the writing sheet without it", () => {
    expect(GLOBALS).not.toMatch(/--glass-|--radius-glass|--ambient/);
    expect(rule(LAYER, DARK)).not.toContain(".sheet");
  });
});
