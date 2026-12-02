import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const CSS = read("./ActionCard.module.css");
const MENU = read("../context-menu/ContextMenu.module.css");

describe("ActionCard CSS (9A)", () => {
  it("keeps both buttons at least 44 px", () => {
    expect(CSS).toMatch(/\.actions > \* \{ min-height: var\(--target, 44px\); min-width: var\(--target, 44px\); \}/);
  });
});

describe("the menu's motion (DIZAJN-PRAVILA 2/2-4)", () => {
  it("opens in 150-250 ms, from 0.95, out of the trigger's corner", () => {
    const rule = MENU.match(/\.menu\[data-placed\] \{[^}]*\}/)![0];
    expect(rule).toContain("transform-origin: top left");
    const ms = Number(rule.match(/animation: menu-in (\d+)ms/)![1]);
    expect(ms).toBeGreaterThanOrEqual(150);
    expect(ms).toBeLessThanOrEqual(250);
    expect(MENU).toMatch(/@keyframes menu-in \{ from \{ opacity: 0; transform: scale\(0\.95\); \}/);
  });

  it("keeps only a short fade with reduced motion", () => {
    const reduced = MENU.slice(MENU.indexOf("@media (prefers-reduced-motion: reduce)"));
    expect(reduced).toContain("animation-name: menu-fade");
    expect(Number(reduced.match(/animation-duration: (\d+)ms/)![1])).toBeLessThanOrEqual(100);
  });

  it("draws danger items in the error colour and a separator line", () => {
    expect(MENU).toContain(".item[data-danger] { color: var(--error); }");
    expect(MENU).toMatch(/\.separator \{ height: 1px;/);
  });
});
