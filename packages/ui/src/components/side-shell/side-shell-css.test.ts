import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "SideShell.module.css"), "utf8");
const narrow = css.slice(css.indexOf("@media (max-width: 640.98px)"), css.indexOf("@media (max-width: 640px)"));

describe("STU-R07 / P-13: up to 640 px the bell and Odjava need no menu", () => {
  it("keeps the foot displayed while closed", () => {
    expect(narrow).not.toMatch(/\.nav,\s*\.foot\s*\{/);
    expect(narrow).toMatch(/\.foot\s*\{[^}]*display:\s*flex/);
  });
  it("hides only the context, quiet links and theme button until the menu opens", () => {
    const hidden = narrow.match(/\.foot > :is\(([^)]*)\)\s*\{\s*display:\s*none/);
    expect(hidden?.[1]).toBe(".context, .quiet, .footButton, .person");
    expect(hidden?.[1]).not.toMatch(/tools|account/);
  });
});

describe("DIZ-TRAKA-TABLET: the closed bar is one row up to 640 px", () => {
  it("lets the brand and the foot take only their own width", () => {
    expect(narrow).toMatch(/\n {2}button\.brand\s*\{\s*width:\s*auto/);
    expect(narrow).not.toMatch(/\n {2}\.foot\s*\{[^}]*flex-basis:\s*100%/);
  });
  it("puts the menu's lines first and the bell and the face on the right of the brand", () => {
    expect(narrow).toMatch(/\n {2}\.brand\s*\{[^}]*margin-right:\s*auto/);
    expect(narrow).toMatch(/\n {2}\.menu\s*\{[^}]*order:\s*-1[^}]*width:\s*var\(--target\)/);
  });
  it("shows only the face while closed and the name in the open drawer", () => {
    expect(narrow).toMatch(/\.side:not\(\[data-open="true"\]\) \.who\s*\{[^}]*clip-path:\s*inset\(50%\)/);
    expect(narrow).not.toMatch(/\.side:not\(\[data-open="true"\]\) \.who\s*\{\s*display:\s*none/);
    expect(narrow).toMatch(/\.side:not\(\[data-open="true"\]\) \.avatarButton\s*\{[^}]*width:\s*var\(--target\)/);
  });
  it("opens the account menu under the face, and above the person in the drawer", () => {
    expect(narrow).toMatch(/\n {2}\.izb\s*\{[^}]*position:\s*absolute[^}]*top:\s*calc\(100% \+ 8px\)/);
    expect(narrow).toMatch(/\.side\[data-open="true"\] \.izb\s*\{[^}]*bottom:\s*calc\(100% \+ 8px\)/);
  });
});

describe("VIZ-MOB-TRAKA-1: one row of 56 px at 640 px and below", () => {
  const small = css.slice(css.indexOf("@media (max-width: 640px)"), css.indexOf("@media (scripting: none) and (max-width: 640px)"));
  const block = (selector: string) => small.slice(small.indexOf(`${selector} {`)).split("}")[0]!;
  it("is one row of 56 px with the page's row in place of the app's name", () => {
    expect(block('.side[data-here="true"]')).toMatch(/min-height:\s*56px/);
    expect(block('.side[data-here="true"] .brand')).toMatch(/display:\s*none/);
    expect(css.slice(0, css.indexOf("@media (max-width: 640.98px)"))).toMatch(/\n\.here\s*\{\s*display:\s*none/);
  });
  it("gives back, the main action and ⋯ targets of 44 px", () => {
    expect(block(".back")).toMatch(/width:\s*var\(--target\)/);
    expect(block(".back")).toMatch(/height:\s*var\(--target\)/);
    expect(block('.side[data-here="true"] .tools button')).toMatch(/min-width:\s*var\(--target\)[^}]*min-height:\s*var\(--target\)/);
    expect(block('.side[data-here="true"] .menu')).toMatch(/width:\s*var\(--target\)/);
  });
  it("keeps the title to one line and Odjava under ⋯ until it opens", () => {
    expect(block(".title")).toMatch(/white-space:\s*nowrap[^}]*text-overflow:\s*ellipsis/);
    expect(block('.side[data-here="true"]:not([data-open="true"]) :is(.account, .avatar)')).toMatch(/display:\s*none/);
    expect(block('.side[data-here="true"] .menuIcon')).toMatch(/display:\s*none/);
  });
});

describe("VIZ-TRAKA-VAL-A: the avatar menu in a low window", () => {
  const menu = css.match(/\n\.izb \{([^}]*)\}/)?.[1] ?? "";
  it("stays inside the viewport and scrolls within itself, so Odjava stays reachable", () => {
    expect(menu).toMatch(/max-height:\s*calc\(100dvh/);
    expect(menu).toMatch(/overflow-y:\s*auto/);
  });
});

describe("Daniel 3. 12.: the glass sheet behind the page", () => {
  const fixed = [...css.matchAll(/([^{}]+)\{[^}]*position:\s*fixed[^}]*backdrop-filter[^}]*\}/g)].map((m) => m[1]!.replace(/\/\*[\s\S]*?\*\//g, "").trim());
  const sheet = fixed.find((selector) => selector.includes("::before") && selector.includes(".shell")) ?? "";
  it("sits on the shell, not on the page that the rail's FLIP moves with a transform", () => {
    expect(sheet).not.toBe("");
    expect(sheet).toMatch(/^\.shell(\[[^\]]*\]|:not\(\[[^\]]*\]\)|:has\(> \.main\))*::before$/);
    expect(fixed.some((selector) => /\.(main|own)(\[[^\]]*\])*::before/.test(selector))).toBe(false);
  });
  it("waits for the shell's mode, so a phone's first paint gets no sheet", () => {
    expect(sheet).toContain('[data-ready="true"]');
    expect(sheet).toContain(':not([data-mode="mobile"])');
  });
  it("is left out where transparency is reduced", () => {
    const start = css.indexOf(sheet);
    const media = css.lastIndexOf("@media", start);
    expect(css.slice(media, start)).toMatch(/^@media \(prefers-reduced-transparency: no-preference\) \{[^}]*\}[^}]*$/);
  });
});