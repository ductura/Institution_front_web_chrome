import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

// VIZ-STAKLO 3/5: the floating surfaces (Figma Popover 329:921, Izbornik 329:925,
// Dialog 327:101460, Zatamnjenje 208:22542) are glass-raised with the
// Staklo/Lebdeća effect; the curtain is the scrim with a 6 px blur.
const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const css = {
  dialog: read("./Dialog.module.css"),
  drawer: read("./drawer/Drawer.module.css"),
  toast: read("./Toast.module.css"),
  popover: read("./popover/Popover.module.css"),
  menu: read("./context-menu/ContextMenu.module.css"),
  picker: read("./date-picker/DatePicker.module.css"),
};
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

describe("floating surfaces are glass-raised (VIZ-STAKLO 3/5)", () => {
  const surfaces = [
    ["drawer", ".drawer", null],
    ["toast", ".toast", "var(--radius-card)"],
    ["popover", ".popover", "var(--radius-card)"],
    ["menu", ".menu", "var(--radius-card)"],
    ["picker", ".popup", "var(--radius-card)"],
  ] as const;

  it.each(surfaces)("%s fills with glass-raised under the fill, on the glass rim", (key, selector, radius) => {
    const block = decls(css[key], selector);
    expect(value(block, "background")).toBe("var(--glass-fill), var(--glass-raised)");
    if (key !== "drawer") expect(value(block, "border")).toBe("1px solid var(--glass-rim)");
    expect(value(block, "box-shadow")).toContain("var(--glass-sheen)");
    if (radius) expect(value(block, "border-radius")).toBe(radius);
  });

  it("fills the dialog with its own dark glass, near black under a brighter top edge", () => {
    const block = decls(css.dialog, ".dialog");
    expect(value(block, "background")).toBe("var(--dialog-fill), var(--dialog-base)");
    expect(value(block, "border")).toBe("1px solid var(--dialog-rim)");
    expect(value(block, "box-shadow")).toBe("var(--dialog-sheen), var(--glass-float)");
    expect(value(block, "border-radius")).toBe("var(--radius-glass)");
    const layer = decls(LAYER, ":root");
    expect(value(layer, "--dialog-ground")).toBe("#151514");
    expect(value(layer, "--dialog-base")).toBe("color-mix(in srgb, var(--dialog-ground) 82%, transparent)");
  });

  it("gives a roomy confirmation 28 px inside, 22 px on a phone, and a larger title, outside the editor look only", () => {
    const roomy = ":global(:root:not([data-editor-look])) .roomy";
    expect(value(decls(css.dialog, roomy), "padding")).toBe("28px");
    expect(value(decls(css.dialog, `${roomy} .title`), "font-size")).toBe("25px");
    expect(css.dialog).toMatch(/@media \(max-width: 640px\) \{\s+:global\(:root:not\(\[data-editor-look\]\)\) \.roomy \{\s+padding: 22px;/);
  });

  it("keeps the dialog's ink-3, error text and field-rule readable over the white sheet", () => {
    const root = decls(GLOBALS, ":root");
    const layer = decls(LAYER, ":root");
    const top = value(layer, "--dialog-fill").match(/#ffffff([0-9a-f]{2})/)!;
    // Worst case: the fill's top stop over the base over the white sheet, as if the scrim were not there.
    const glass = over([255, 255, 255], parseInt(top[1]!, 16) / 255, over(rgb(value(layer, "--dialog-ground")), 0.82, rgb("#fcfbf8")));
    expect(contrast(rgb(value(root, "--ink-3")), glass)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(rgb(value(root, "--error")), glass)).toBeGreaterThanOrEqual(3);
    expect(contrast(rgb(value(root, "--field-rule")), glass)).toBeGreaterThanOrEqual(3);
    const dimmed = over([0, 0, 0], 0x88 / 255, rgb("#fcfbf8"));
    const modal = over([255, 255, 255], parseInt(top[1]!, 16) / 255, over(rgb(value(layer, "--dialog-ground")), 0.82, dimmed));
    expect(contrast(rgb(value(root, "--error")), modal)).toBeGreaterThanOrEqual(4.5);
  });

  it("floats the drawer, toast, popover and menu on glass-float", () => {
    for (const [key, selector] of [["drawer", ".drawer"], ["toast", ".toast"], ["popover", ".popover"], ["menu", ".menu"]] as const) {
      expect(value(decls(css[key], selector), "box-shadow")).toBe("var(--glass-sheen), var(--glass-float)");
    }
  });

  it("keeps the menu glass everywhere but on a plate, where it is opaque in the plate's colour", () => {
    expect(decls(css.menu, ".menu")).not.toMatch(/--menu-(ground|shadow)/u);
    const plate = decls(css.menu, '.menu[data-ground="plate"]');
    expect(value(plate, "background")).toBe("var(--menu-ground)");
    expect(value(plate, "box-shadow")).toBe("var(--menu-shadow)");
  });

  it("blurs the dialog and drawer on an isolated layer, so a fixed popover inside keeps the viewport", () => {
    for (const [key, selector] of [["dialog", ".dialog"], ["drawer", ".drawer"]] as const) {
      expect(value(decls(css[key], selector), "isolation")).toBe("isolate");
      expect(() => value(decls(css[key], selector), "backdrop-filter")).toThrow();
      expect(value(decls(css[key], `${selector}::before`), "backdrop-filter")).toBe("var(--glass-blur)");
    }
  });

  it("dims the page under a modal with the scrim (#00000088) and a 6 px blur", () => {
    expect(value(decls(GLOBALS, ":root"), "--scrim")).toBe("#0008");
    expect(value(decls(LAYER, ":root"), "--glass-scrim-blur")).toBe("blur(6px)");
    for (const [key, selector] of [["dialog", ".dialog::backdrop"], ["drawer", ".drawer::backdrop"]] as const) {
      const block = decls(css[key], selector);
      expect(value(block, "background")).toBe("var(--scrim)");
      expect(value(block, "backdrop-filter")).toBe("var(--glass-scrim-blur)");
    }
  });

  it("drops the glass in the flow of a page", () => {
    expect(value(decls(css.dialog, ".inline"), "background")).toBe("var(--card)");
    expect(value(decls(css.dialog, ".inline::before"), "content")).toBe("none");
    expect(value(decls(css.drawer, ".inline::before"), "content")).toBe("none");
    expect(value(decls(css.toast, ".inline .toast"), "backdrop-filter")).toBe("none");
  });

  it("uses no accent as text on glass-raised (3.51 : 1 over the white sheet in the dark theme)", () => {
    for (const source of Object.values(css)) expect(source).not.toMatch(/(^|[;\s{])color:\s*var\(--accent\)/);
  });

  it("keeps ink-3, the error text and field-rule readable on dark glass-raised over the white sheet", () => {
    const root = decls(GLOBALS, ":root");
    const layer = decls(LAYER, ":root");
    expect(value(layer, "--glass-raised")).toBe("color-mix(in srgb, var(--raised) 88%, transparent)");
    const top = value(layer, "--glass-fill").match(/#ffffff([0-9a-f]{2})/)!;
    expect(GLOBALS).toContain("--sheet: #fcfbf8;");
    // Worst case: the fill's top stop over 88 % raised over the white sheet.
    const glass = over([255, 255, 255], parseInt(top[1]!, 16) / 255, over(rgb(value(root, "--raised")), 0.88, rgb("#fcfbf8")));
    expect(contrast(rgb(value(root, "--ink-3")), glass)).toBeGreaterThanOrEqual(4.5);
    // The error text sits only in the modal dialog, so over the 53 % scrim (inline it is on --card).
    const dimmed = over([0, 0, 0], 0x88 / 255, rgb("#fcfbf8"));
    const modal = over([255, 255, 255], parseInt(top[1]!, 16) / 255, over(rgb(value(root, "--raised")), 0.88, dimmed));
    expect(contrast(rgb(value(root, "--error")), modal)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(rgb(value(root, "--error")), glass)).toBeGreaterThanOrEqual(3);
    expect(contrast(rgb(value(root, "--field-rule")), glass)).toBeGreaterThanOrEqual(3);
    expect(contrast(rgb(value(root, "--accent")), glass)).toBeLessThan(4.5);
  });
});
