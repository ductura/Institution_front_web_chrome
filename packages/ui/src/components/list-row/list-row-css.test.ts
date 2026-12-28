import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

const CSS = readFileSync(new URL("./ListRow.module.css", import.meta.url), "utf8");

describe("ListRow rules in CSS", () => {
  it("takes its height and text size from the density tokens, with airy fallbacks", () => {
    expect(CSS).toContain("min-height: var(--dens-row, 56px)");
    expect(CSS).toContain("font-size: var(--dens-text, var(--fs-ui))");
  });

  it("separates rows with a 1 px rule, none after the last", () => {
    expect(CSS).toMatch(/\.row \+ \.row \{ border-top: 1px solid var\(--rule-2\); \}/);
    expect(CSS).not.toMatch(/\.row\s*\{[^}]*border-bottom/);
  });

  it("keeps the action target at 44 px and moves it under the text on a phone", () => {
    expect(CSS).toMatch(/\.action > \* \{ min-width: var\(--target, 44px\); min-height: var\(--target, 44px\); \}/);
    const phone = CSS.slice(CSS.indexOf("@media (max-width: 640px)"));
    expect(phone).toMatch(/\.row \{ grid-template-columns: minmax\(0, 1fr\)/);
    expect(phone).toMatch(/\.action > \* \{ width: 100%; \}/);
  });
});
