import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

const CSS = readFileSync(new URL("./SectionPanel.module.css", import.meta.url), "utf8");

describe("SectionPanel glass (VIZ-STAKLO)", () => {
  it("uses the panel glass on the rim with the sheen and the glass radius", () => {
    expect(CSS).toContain("background: var(--glass-fill), var(--glass-panel)");
    expect(CSS).toContain("border: 1px solid var(--glass-rim)");
    expect(CSS).toContain("border-radius: var(--radius-glass, 14px)");
    expect(CSS).toContain("box-shadow: var(--glass-sheen)");
    expect(CSS).toMatch(/\.panel::before \{[^}]*backdrop-filter: var\(--glass-blur\)/);
  });

  it("sets the title in the serif and the gap from the density token", () => {
    expect(CSS).toMatch(/\.title \{[^}]*font-family: var\(--ff-display\)/);
    expect(CSS).toContain("gap: var(--dens-gap, var(--space-6))");
  });

  it("forces no paper on what is inside", () => {
    expect(CSS).not.toMatch(/--paper|var\(--card\)|var\(--well\)/);
    expect(CSS).not.toMatch(/\.panel\s*[>\s]\s*\*/);
  });
});
