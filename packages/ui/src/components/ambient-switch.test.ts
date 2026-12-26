import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

// Look A (Daniel 26. 12. 2026.): every screen stands on the editor's one calm ground, with no
// light fields on it (they came with VIZ-STAKLO 5/5), and every choice of a few is the glass
// switch (Figma Prekidač 229:105287, `.segmented`): a faint pill, the open choice a
// brighter pill in full ink.
const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const LAYER = read("../tokens/prototype.css");
const GLOBALS = read("../tokens/globals.css");
const SEG = read("./segmented/SegmentedControl.module.css");
const BUTTON = read("./Button.module.css");
const SIDE = read("./side-shell/SideShell.module.css");
const APPEARANCE = read("../../../app/src/host/settings/display/appearance-settings.css");
const EDITOR = read("../../../app/src/host/editor/shell/prototype-look.css");
const STEP = read("../submission-step/submission-step.module.css");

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

describe("one calm ground on every screen (look A)", () => {
  it("keeps the editor's frame on the prototype's flat ground (ED-CIJELI: editor.css body)", () => {
    const editor = decls(read("../../../../src/components/editor/layout/Layout.module.css"), ".app");
    expect(value(editor, "background")).toBe("var(--ground)");
  });

  it("is the editor's ground in the dark theme", () => {
    const editor = value(decls(EDITOR, ':root[data-editor-look]:not([data-theme="light"])'), "--ground");
    expect(value(decls(APPEARANCE, 'html:root:not([data-theme="light"])'), "--ground")).toBe(editor);
  });

  it("lays no light fields and no sheet over it, in either theme", () => {
    for (const theme of [":root", ':root[data-theme="light"]:has(#prijava-kartica, #pocetna-naslov),\n:root[data-theme="light"]:not(:has(#prijava-kartica, #pocetna-naslov))'])
      expect(value(decls(LAYER, theme), "--ambient")).toBe("linear-gradient(transparent, transparent)");
    expect(value(decls(APPEARANCE, "html:root, html:root body, html:root [data-shell-role]"), "--ambient")).toBe("none");
    for (const shell of ['html:root:not([data-theme="light"]) [data-shell-role][data-ready]::before',
      'html:root[data-theme="light"] :is([data-shell-role="student"], [data-shell-role="teacher"])[data-ready]::before'])
      expect(value(decls(APPEARANCE, shell), "content")).toBe("none");
  });

  it("keeps the ground the rail and the phone header were drawn on under them, and only there", () => {
    const dark = 'html:root:not([data-theme="light"], [data-editor-look]) [data-shell-role]';
    expect(value(decls(APPEARANCE, dark), "background"))
      .toBe("linear-gradient(#202020, #202020) 0 0 / var(--rail-w) 100% no-repeat fixed, var(--ground)");
    const backing = decls(APPEARANCE, `${dark}::after`);
    expect(value(backing, "background")).toBe("#202020");
    expect(value(backing, "grid-area")).toBe(value(decls(APPEARANCE, `${dark} > aside`), "grid-area"));
  });

  it("paints the body and the side shell with that ground, fixed", () => {
    const body = decls(LAYER, "body:not(:has(#prijava-kartica, #pocetna-naslov))");
    expect(value(body, "background")).toBe("var(--ambient), var(--ground)");
    expect(value(body, "background-attachment")).toBe("fixed");
    const shell = decls(SIDE, ".shell");
    expect(value(shell, "background")).toBe("var(--ambient), var(--ground)");
    expect(value(shell, "background-attachment")).toBe("fixed");
  });

  it("keeps the ground plain with reduced transparency", () => {
    const at = LAYER.indexOf("@media (prefers-reduced-transparency: reduce)");
    expect(LAYER.slice(at, LAYER.indexOf("\n}\n", at))).toContain("--ambient: linear-gradient(transparent, transparent);");
  });

  it("makes the side rail and the step bar glass-bar with the blur on a layer", () => {
    const side = decls(SIDE, ".side");
    expect(value(side, "background")).toBe("var(--glass-fill), var(--glass-bar)");
    expect(value(side, "isolation")).toBe("isolate");
    expect(() => value(side, "backdrop-filter")).toThrow();
    expect(value(decls(SIDE, ".side::before"), "backdrop-filter")).toBe("var(--glass-blur)");
    const bar = decls(STEP, ".bar");
    expect(value(bar, "background")).toBe("var(--glass-fill), var(--glass-bar)");
    expect(() => value(bar, "backdrop-filter")).toThrow();
    expect(value(decls(STEP, ".bar::before"), "backdrop-filter")).toBe("var(--glass-blur)");
  });
});

describe("every choice of a few is the glass switch (VIZ-STAKLO 5/5)", () => {
  it("draws `.segmented`, the SegmentedControl and tone=segment as one pill", () => {
    const pill = "color-mix(in srgb, var(--ink) 4%, transparent)";
    const on = "color-mix(in srgb, var(--ink) 8%, transparent)";
    expect(value(decls(LAYER, ".segmented"), "background")).toBe(pill);
    expect(value(decls(LAYER, ".segmented"), "border-radius")).toBe("999px");
    expect(value(decls(SEG, ".seg"), "background")).toBe(pill);
    expect(value(decls(SEG, ".seg"), "border-radius")).toBe("999px");
    expect(value(decls(SEG, '.seg :is(button, a)[aria-pressed="true"]'), "background")).toBe(on);
    expect(value(decls(LAYER, '.segmented > button:not([data-tone]):is([aria-pressed="true"], [aria-selected="true"])'), "background")).toBe(on);
    expect(value(decls(BUTTON, '.button[data-tone="segment"]:is([aria-pressed="true"], [aria-selected="true"])'), "background")).toBe(on);
    for (const block of [decls(SEG, ".seg :is(button, a)"), decls(LAYER, ".segmented > button:not([data-tone])"), decls(BUTTON, '.button[data-tone="segment"]')]) {
      expect(value(block, "color")).toBe("var(--ink-3)");
      expect(value(block, "border-radius")).toBe("999px");
    }
  });

  it("changes colour at once, with no transition (a theme switch must not leave the old ink mid-fade: axe light, WEB#1195)", () => {
    for (const block of [
      decls(SEG, ".seg :is(button, a)"),
      decls(LAYER, ".segmented > button:not([data-tone])"),
      decls(LAYER, ".modes__item,\n.sheet-theme__option,\n.panel-tabs__tab"),
      decls(BUTTON, '.button[data-tone="segment"]'),
    ]) expect(block).not.toMatch(/transition/);
  });

  it("slides the pressed pill on the move curve in 300 ms and makes it jump under reduced motion (K1, Daniel 3 Dec 2026)", () => {
    expect(SEG).toContain("transition: transform 300ms cubic-bezier(.65, 0, .35, 1)");
    expect(SEG).toMatch(/prefers-reduced-motion: reduce\) \{ \.seg\[data-slide="on"\] > \.pad \{ transition: none; \} \}/);
    expect(value(decls(SEG, ".pad"), "background")).toBe(value(decls(SEG, '.seg :is(button, a)[aria-pressed="true"]'), "background"));
  });

  it("keeps the switch readable on dark glass-card over the ground (Dizajner: 5.13 and 6.73)", () => {
    const root = decls(GLOBALS, ":root");
    const layer = decls(LAYER, ":root");
    const top = parseInt(value(layer, "--glass-fill").match(/#ffffff([0-9a-f]{2})/)![1]!, 16) / 255;
    const ink = rgb(value(root, "--ink"));
    const card = over([255, 255, 255], top, over(rgb(value(root, "--card")), 0.76, rgb(value(root, "--ground"))));
    const pill = over(ink, 0.04, card);
    const pressed = over(ink, 0.08, pill);
    expect(contrast(rgb(value(root, "--ink-3")), pill)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(ink, pressed)).toBeGreaterThanOrEqual(4.5);
  });
});

describe("the page of look A in the dark theme", () => {
  const ground = value(decls(APPEARANCE, 'html:root:not([data-theme="light"])'), "--ground");
  const page = decls(APPEARANCE, ':where(html:root:not([data-theme="light"], [data-editor-look], [data-display-contrast="more"])\n  :is([data-shell-role="student"], [data-shell-role="teacher"]) [data-page="true"]:not(:has([data-overview])))');
  const surfaces = [ground, ...["--card", "--chrome", "--raised", "--hover", "--selected", "--well", "--field"].map((name) => value(page, name))];

  it("reads on every one of its surfaces (WCAG AA), the gold as text too", () => {
    for (const name of ["--ink", "--ink-2", "--ink-3", "--ink-muted", "--accent", "--accent-hover"])
      for (const surface of surfaces) expect(contrast(rgb(value(page, name)), rgb(surface)), `${name} on ${surface}`).toBeGreaterThanOrEqual(4.5);
    expect(contrast(rgb(value(page, "--accent-ink")), rgb(value(page, "--accent")))).toBeGreaterThanOrEqual(4.5);
  });

  it("shows the edge of a field at 3:1", () => {
    for (const surface of surfaces) expect(contrast(rgb(value(page, "--field-rule")), rgb(surface)), surface).toBeGreaterThanOrEqual(3);
  });
});
