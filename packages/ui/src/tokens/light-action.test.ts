import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

// G81: both themes use Sky Blue, with stronger contrast on light filled actions.
const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const TOKENS = read("./tokens.css");
const LIGHT = /\n:root\[data-theme="light"\] \{\n([^}]*--cta-fill:[^}]*)\}/.exec(TOKENS)?.[1] ?? "";
const token = (name: string) => new RegExp(`${name}: (#[0-9a-f]{6});`).exec(LIGHT)?.[1] ?? "";

function contrast(a: string, b: string): number {
  const lum = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const s = parseInt(hex.slice(i, i + 2), 16) / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * bl!;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

describe("the main action of the light theme", () => {
  it("is defined for the light theme only, so the dark one uses its Sky Blue accent", () => {
    expect(TOKENS.match(/--cta-fill:/g)).toHaveLength(1);
    expect(LIGHT).toContain("--cta-fill:");
    expect(TOKENS).toContain("--accent: #55acff;");
    expect(read("./warm-paper.css")).toContain("--accent: #0066ad;");
  });

  it("reads at 7:1 or more, at rest and under the pointer", () => {
    for (const fill of ["--cta-fill", "--cta-fill-hover"]) {
      expect(contrast(token(fill), token("--cta-fill-ink"))).toBeGreaterThanOrEqual(7);
    }
  });

  it("fills the shared buttons", () => {
    const fill = "background: var(--cta-fill, var(--accent));";
    expect(read("../components/Button.module.css")).toContain(fill);
    expect(read("./prototype.css")).toContain(fill);
  });

  it("leaves the text of a work in its serif", () => {
    expect(LIGHT).toContain("--ff-heading:");
    expect(TOKENS).not.toContain("--ff-manuscript:");
  });
});
