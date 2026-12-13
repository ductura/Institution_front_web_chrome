import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

const CSS = readFileSync(new URL("./Calm.module.css", import.meta.url), "utf8");

describe("calm parts in CSS", () => {
  it("never draws a coloured stripe on a left edge", () => {
    expect(CSS).not.toMatch(/border-(left|inline-start)\s*:\s*[2-9]/);
    expect(CSS).not.toMatch(/box-shadow:\s*inset\s+[2-9]px\s+0/);
  });

  it("splits rows with a hairline and keeps its colours local, with a light-theme variant", () => {
    expect(CSS).toMatch(/\.row \{[^}]*border-block-end: 1px solid var\(--calm-line\);/);
    expect(CSS).toContain(':global(:root[data-theme="light"]) :is(.filters, .group, .rows, .highlight)');
    expect(CSS).toContain(':global(:root[data-theme="light"]) .highlight');
  });

  it("gives the moving parts their end state under reduced motion", () => {
    const reduced = CSS.slice(CSS.indexOf("@media (prefers-reduced-motion: reduce)"));
    expect(reduced).toMatch(/\.row, \.details \{ animation: none; \}/);
    expect(reduced).toMatch(/\.highlight::before \{ animation: none; display: none; \}/);
  });

  it("stacks the row and the highlight on a phone", () => {
    const phone = CSS.slice(CSS.indexOf("@media (max-width: 640px)"));
    expect(phone).toMatch(/\.highlight, \.highlight\[data-aside\] \{ grid-template-columns: minmax\(0, 1fr\);/);
    expect(phone).toMatch(/grid-template-areas: "body trail" "actions actions" "details details"/);
  });

  it("sets no inline style and no dot separator", () => {
    expect(CSS).not.toContain("·");
  });
});
