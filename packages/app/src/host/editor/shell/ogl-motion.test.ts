import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// ED-OGL-13: the motion of the sample paper (public/ogledni-rad/editor.css lines 95, 170-171, mobile.css line 50).
const css = readFileSync(join(__dirname, "ogl-base.css"), "utf8");

describe("sample-paper motion in ogl-base.css", () => {
  it("leaves the dialog opening motion to ogl-dialog.module.css, so it does not run twice", () => {
    expect(css).not.toContain("ogl-open");
  });

  it("grows the meter fill in .2s", () => {
    expect(css).toMatch(/\[data-foot-meter\] > i \{ transition: width \.2s; \}/u);
  });

  it("switches transitions, animations and smooth scrolling off for reduced motion", () => {
    const block = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)"));
    expect(block).toContain("transition: none !important");
    expect(block).toContain("animation: none !important");
    expect(block).toContain("scroll-behavior: auto !important");
  });
});
