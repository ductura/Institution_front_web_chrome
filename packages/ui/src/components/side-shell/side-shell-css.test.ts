import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "SideShell.module.css"), "utf8");
const narrow = css.slice(css.indexOf("@media (max-width: 799.98px)"), css.indexOf("@media (max-width: 640px)"));

describe("STU-R07 / P-13: below 800 px the bell and Odjava need no menu", () => {
  it("keeps the foot displayed while closed", () => {
    expect(narrow).not.toMatch(/\.nav,\s*\.foot\s*\{/);
    expect(narrow).toMatch(/\.foot\s*\{[^}]*display:\s*flex/);
  });
  it("hides only the context, quiet links and theme button until the menu opens", () => {
    const hidden = narrow.match(/:is\(\.foot, \.more\) > :is\(([^)]*)\)\s*\{\s*display:\s*none/);
    expect(hidden?.[1]).toBe(".context, .quiet, .footButton");
    expect(hidden?.[1]).not.toMatch(/tools|account/);
  });
});

describe("VIZ-MOB-TRAKA-1: one row of 56 px at 640 px and below", () => {
  const small = css.slice(css.indexOf("@media (max-width: 640px)"), css.indexOf("@media (scripting: none) and (max-width: 640px)"));
  const block = (selector: string) => small.slice(small.indexOf(`${selector} {`)).split("}")[0]!;
  it("is one row of 56 px with the page's row in place of the app's name", () => {
    expect(block('.side[data-here="true"]')).toMatch(/min-height:\s*56px/);
    expect(block('.side[data-here="true"] .brand')).toMatch(/display:\s*none/);
    expect(css.slice(0, css.indexOf("@media"))).toMatch(/\.here\s*\{\s*display:\s*none/);
  });
  it("gives back, the main action and ⋯ targets of 44 px", () => {
    expect(block(".back")).toMatch(/width:\s*var\(--target\)/);
    expect(block(".back")).toMatch(/height:\s*var\(--target\)/);
    expect(block('.side[data-here="true"] .tools button')).toMatch(/min-width:\s*var\(--target\)[^}]*min-height:\s*var\(--target\)/);
    expect(block('.side[data-here="true"] .menu')).toMatch(/width:\s*var\(--target\)/);
  });
  it("keeps the title to one line and Odjava under ⋯ until it opens", () => {
    expect(block(".title")).toMatch(/white-space:\s*nowrap[^}]*text-overflow:\s*ellipsis/);
    expect(block('.side[data-here="true"]:not([data-open="true"]) .account')).toMatch(/display:\s*none/);
  });
});

describe("VIZ-POLIR-1: the rail's labels, the open item and the path bar", () => {
  const top = css.slice(0, css.indexOf("@media"));
  const rule = (selector: string) => top.slice(top.indexOf(`${selector} {`)).split("}")[0]!;
  it("breaks the rail's labels only between words, and nothing in the foot mid-word", () => {
    expect(rule(".nav a")).toMatch(/font-size:\s*var\(--fs-2xs\)/);
    expect(rule(".nav a")).toMatch(/overflow-wrap:\s*normal/);
    expect(css).not.toMatch(/hyphens:\s*auto/);
    expect(css).not.toMatch(/overflow-wrap:\s*break-word/);
  });
  it("draws the open item as the switch's 8 % pill in full ink, not bold", () => {
    const open = rule('.nav a[aria-current="page"]');
    expect(open).toMatch(/background:\s*color-mix\(in srgb, var\(--ink\) 8%, transparent\)/);
    expect(open).toMatch(/color:\s*var\(--ink\)/);
    expect(open).not.toMatch(/font-weight:\s*[6-9]00/);
  });
  it("does not make the path bar sticky, so the sticky teacher work bar (top 0, z-index 5) is never covered", () => {
    expect(rule(".topbar")).not.toMatch(/position:\s*sticky/);
  });
  it("makes the path bar glass with the blur on a layer, and hides it at 640 px and below", () => {
    expect(rule(".topbar")).toMatch(/background:\s*var\(--glass-fill\), var\(--glass-bar\)/);
    expect(rule(".topbar")).not.toMatch(/backdrop-filter/);
    expect(rule(".topbar::before")).toMatch(/backdrop-filter:\s*var\(--glass-blur\)/);
    const small = css.slice(css.indexOf("@media (max-width: 640px)"));
    expect(small.slice(small.indexOf(".topbar {")).split("}")[0]).toMatch(/display:\s*none/);
  });
});
