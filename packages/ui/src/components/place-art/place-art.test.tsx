// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it } from "vitest";

import { PlaceArt } from "./PlaceArt";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "PlaceArt.module.css"), "utf8");

describe("PlaceArt (IKONE.md §3)", () => {
  it("draws the place's art hidden from readers, with the caller's class", () => {
    const host = document.createElement("div");
    const root = createRoot(host);
    act(() => root.render(<PlaceArt name="courses" className="extra" />));
    const art = host.firstElementChild!;
    expect(art.getAttribute("aria-hidden")).toBe("true");
    expect(art.className).toMatch(/extra/);
    expect(art.querySelector("svg")).not.toBeNull();
    act(() => root.unmount());
  });

  it("comes in once within 300 ms and never loops", () => {
    expect(css).toMatch(/animation:\s*come 300ms/);
    expect(css).not.toMatch(/infinite/);
    expect(css).toMatch(/from \{[^}]*blur\(4px\)[^}]*scale\(\.8\)/);
  });

  it("leans at most 2 px, 6 degrees and 1.08 under the card's pointer or focus", () => {
    expect(css).toMatch(/:is\(:hover, :focus-within\)/);
    expect(css).toMatch(/translateY\(-2px\) rotate\(-6deg\) scale\(1\.08\)/);
  });

  it("stands still with reduced motion", () => {
    const reduced = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)"));
    expect(reduced).toMatch(/animation:\s*none/);
    expect(reduced).toMatch(/transform:\s*none/);
  });
});
