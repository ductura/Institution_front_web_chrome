import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

// VIZ-STAKLO 4/5: cards, items and rows on the ground are glass-card (76 %), panels
// glass-panel (78 %), on the glass rim with the sheen (Figma Card 8:232, Ploča 275:317).
// Panels take --radius-glass (14 px); since 6. 12. the Card too (below).
const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const CARD = read("./Card.module.css");
const GLOBALS = read("../tokens/globals.css");
const LAYER = read("../tokens/prototype.css");

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The declarations of the first rule whose selector is exactly `selector`. */
function decls(source: string, selector: string): string {
  const at = source.search(new RegExp(`(^|\\n|\\})\\s*${escape(selector)}\\s*\\{`));
  if (at === -1) throw new Error(`no rule for ${selector}`);
  const open = source.indexOf("{", at);
  return source.slice(open + 1, source.indexOf("}", open));
}

function value(block: string, name: string): string {
  const match = block.match(new RegExp(`(?:^|[;\\s{])${escape(name)}:\\s*([^;]+);`));
  if (!match) throw new Error(`no ${name}`);
  return match[1]!.trim().toLowerCase();
}

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const over = (top: number[], alpha: number, under: number[]) => top.map((c, i) => c * alpha + under[i]! * (1 - alpha));
function contrast(a: number[], b: number[]): number {
  const lum = (c: number[]) => {
    const [r, g, bl] = c.map((v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * bl!;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

const GROUND = ":is(.card, .item, .row, .panel):not(.sheet *, .ed-sheet *)";

describe("cards and panels on the ground are glass (VIZ-STAKLO 4/5)", () => {
  // Daniel 6. 12.: every card is the task card of Moji zadaci (TasksDesk .item) as plain glass, without the course
  // colour: the sheet, the lit white rim, 14 px corners, the float; opaque with reduced transparency.
  it("makes the Card the plain glass sheet of the task card, 14 px corners, blur on an isolated layer", () => {
    const card = decls(CARD, ".card");
    expect(value(card, "background")).toMatch(/color-mix\(in oklch, var\(--raised\) 62%, transparent\)$/);
    expect(value(card, "background")).not.toMatch(/--accent|--kc/);
    expect(value(card, "border")).toBe("1px solid var(--glass-rim)");
    expect(value(card, "border-radius")).toBe("var(--radius-glass)");
    expect(value(card, "box-shadow")).toBe("var(--glass-sheen), var(--glass-float)");
    expect(value(card, "isolation")).toBe("isolate");
    expect(() => value(card, "backdrop-filter")).toThrow();
    expect(value(decls(CARD, ".card::before"), "backdrop-filter")).toBe("var(--glass-blur)");
    expect(value(decls(CARD, ".card::after"), "background")).not.toMatch(/--accent|--kc/);
    expect(value(decls(CARD, ".card:hover"), "border-color")).toBe("var(--rule)");
    expect(() => value(decls(CARD, ".card:hover"), "transform")).toThrow();
    const reduced = CARD.slice(CARD.indexOf("@media (prefers-reduced-transparency: reduce)"));
    expect(reduced).toMatch(/\.card \{ background: var\(--card\); \}/);
    expect(value(decls(CARD, '.card[aria-disabled="true"]'), "background")).toBe("var(--well)");
  });

  it("makes the Card opaque with the person's higher contrast, at the weight of .card, so the flat section and the disabled card still win", () => {
    const more = ':where(:global(html[data-display-contrast="more"])) .card';
    expect(value(decls(CARD, more), "background")).toBe("var(--card)");
    expect(CARD.indexOf(more)).toBeGreaterThan(CARD.indexOf("\n.card {"));
    expect(CARD.indexOf(more)).toBeLessThan(CARD.indexOf('.card[aria-disabled="true"]'));
  });

  it("makes the Card the opaque paper card on the writer's white sheet, whose ink is dark", () => {
    // The light sheet redefines --card and the ink but not --raised, so the shell's glass would be dark under dark ink.
    expect(value(decls(CARD, ':global(.sheet[data-sheet-theme="light"]) .card'), "background")).toBe("var(--card)");
  });

  it("keeps the ink readable on the Card's sheet over the ground in both themes", () => {
    const g = GLOBALS;
    const pick = (from: number, name: string) => rgb(g.slice(from).match(new RegExp(`${escape(name)}:\\s*(#[0-9a-f]{6})`))![1]!);
    for (const from of [0, g.indexOf("--ground: #f3f2ee")]) {
      const sheet = over([255, 255, 255], 0.07, over(pick(from, "--raised"), 0.62, pick(from, "--ground")));
      for (const ink of ["--ink", "--ink-2", "--ink-3"]) expect(contrast(pick(from, ink), sheet)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("makes the prototype's .card, .item, .row and .panel glass outside a sheet", () => {
    const block = decls(LAYER, GROUND);
    expect(value(block, "background")).toBe("var(--glass-fill), var(--glass-card)");
    expect(value(block, "border-color")).toBe("var(--glass-rim)");
    expect(value(block, "isolation")).toBe("isolate");
    expect(() => value(block, "border-radius")).toThrow();
    expect(value(decls(LAYER, `${GROUND}::before`), "backdrop-filter")).toBe("var(--glass-blur)");
    const panel = decls(LAYER, ".panel:not(.sheet *, .ed-sheet *)");
    expect(value(panel, "background")).toBe("var(--glass-fill), var(--glass-panel)");
    expect(value(panel, "border-radius")).toBe("var(--radius-glass)");
    expect(value(decls(LAYER, ":root"), "--radius-glass")).toBe("14px");
  });

  it("falls back to the opaque bases with reduced transparency", () => {
    const at = LAYER.indexOf("@media (prefers-reduced-transparency: reduce)");
    const reduced = LAYER.slice(at, LAYER.indexOf("\n}\n", at));
    expect(reduced).toContain("--glass-card: var(--card);");
    expect(reduced).toContain("--glass-panel: var(--chrome);");
    expect(reduced).toContain("--glass-blur: none;");
  });

  it("keeps the ink readable on dark glass-card and glass-panel over the ground, accent included (over the plain ground; the light fields come in 5/5)", () => {
    const root = decls(GLOBALS, ":root");
    const layer = decls(LAYER, ":root");
    expect(value(layer, "--glass-card")).toBe("color-mix(in srgb, var(--card) 76%, transparent)");
    expect(value(layer, "--glass-panel")).toBe("color-mix(in srgb, var(--chrome) 78%, transparent)");
    const top = parseInt(value(layer, "--glass-fill").match(/#ffffff([0-9a-f]{2})/)![1]!, 16) / 255;
    const ground = rgb(value(root, "--ground"));
    const card = over([255, 255, 255], top, over(rgb(value(root, "--card")), 0.76, ground));
    const panel = over([255, 255, 255], top, over(rgb(value(root, "--chrome")), 0.78, ground));
    for (const surface of [card, panel]) {
      for (const ink of ["--ink", "--ink-2", "--ink-3"]) expect(contrast(rgb(value(root, ink)), surface)).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrast(rgb(value(root, "--accent")), card)).toBeGreaterThanOrEqual(4.5);
  });
});
