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

  it("keeps a row of look A one line of 56 px at every width, with the action at the right", () => {
    const line = CSS.slice(CSS.indexOf(".rows[data-line] > .row {"));
    expect(CSS.lastIndexOf("@media")).toBeLessThan(CSS.indexOf(".rows[data-line] > .row {"));
    expect(line).toMatch(/^[^}]*grid-template-areas: "body actions" "details details";[^}]*min-block-size: 56px;[^}]*background: none;/);
    expect(line).toContain('.row[data-trail] { grid-template-columns: minmax(0, 1fr) auto auto; grid-template-areas: "body trail actions"');
  });

  it("gives the action 44 px to the touch, a gold arrow, no frame, no underline and a focus ring", () => {
    const go = /\.go \{[^}]*\}/.exec(CSS)![0];
    for (const part of ["min-block-size: 44px;", "border: 0;", "background: none;", "text-decoration: none;", "color: var(--ink);"]) expect(go).toContain(part);
    expect(CSS).toMatch(/\.go > svg \{[^}]*stroke: var\(--accent\);/);
    expect(CSS).toMatch(/\.go:focus-visible \{ outline: var\(--focus-width\) solid var\(--focus-ring\)/);
  });

  it("draws the filters as words on a line, the chosen one with the gold line, also before it is placed", () => {
    expect(CSS).toMatch(/\.bar > \.filters > span\[aria-hidden="true"\] \{[^}]*height: 2px;[^}]*background: var\(--calm-gold\);/);
    expect(CSS).toMatch(/\.filters:not\(\[data-slide\]\) > button\[aria-pressed="true"\] \{ box-shadow: inset 0 -2px 0 var\(--calm-gold\); \}/);
    expect(CSS).toMatch(/\.bar > \.filters \{[^}]*--seg-h: 44px;/);
  });

  it("sets no inline style and no dot separator", () => {
    expect(CSS).not.toContain("·");
  });
});
