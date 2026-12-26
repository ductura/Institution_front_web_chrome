import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

const CSS = readFileSync(new URL("./PageFrame.module.css", import.meta.url), "utf8");

describe("PageFrame rules in CSS", () => {
  it("centres the title in the home's 832 px column at the page title size", () => {
    expect(CSS).toMatch(/div\.frame \{[^}]*max-inline-size: 832px/);
    expect(CSS).toMatch(/\.head \{[^}]*text-align: center/);
    expect(CSS).toMatch(/h1\.title \{[^}]*font-size: var\(--fs-title-lg\)/);
  });
});
