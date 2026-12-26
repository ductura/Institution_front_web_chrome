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

  it("takes the sample's colour change and press for buttons, disclosure rows and links", () => {
    const sample = readFileSync(join(__dirname, "../../../../public/ogledni-rad/editor.css"), "utf8");
    const motion = "background .16s,color .16s,opacity .16s,border-color .16s";
    expect(sample).toContain(`transition:${motion}`);
    expect(sample).toContain("button:active{filter:brightness(.91)}");
    const rule = /:where\(button, summary, a:not\(\.ProseMirror \*\)\) \{\s*transition: ([^;]+);/u.exec(css);
    expect(rule?.[1]?.replaceAll(", ", ",")).toBe(motion);
    expect(css).toContain(":where(:active) { filter: brightness(.91); }");
  });

  it("limits the manual switch to editor decorations, preserving focus and selection rings", () => {
    const selector = ":root[data-editor-look][data-editor-simple]";
    const rules = css.slice(css.indexOf(selector));
    expect(rules).toContain("--lift: none;");
    expect(rules).toContain("--menu-shadow: none;");
    expect(rules).toContain("--shadow: none;");
    expect(rules).toContain(selector + " *::before");
    expect(rules).toContain(selector + " *::after");
    expect(rules).toContain("animation: none !important;");
    expect(rules).toContain("transition: none !important;");
    expect(rules).toContain("scroll-behavior: auto !important;");
    expect(rules).toContain(selector + ' :is(dialog, [role="menu"], [data-card-quote]):not(:focus-visible)');
    expect(rules.match(/box-shadow:/gu)).toHaveLength(1);
  });

  it("gives a bookmark jump a static screen outline with the manual setting alone", () => {
    const marks = readFileSync(join(__dirname, "../toolbar/ToolbarBookmarks.module.css"), "utf8");
    expect(marks).toMatch(/@media screen\s*\{\s*:global\(:root\[data-editor-look\]\[data-editor-simple\]\) \.flashing \{ outline: 2px solid var\(--accent\);/u);
    expect(marks).toContain(".flashing { animation: none; outline: none; }");
  });

  it("removes primary button decoration without hiding the keyboard focus indicator", () => {
    const simple = css.slice(css.indexOf(":root[data-editor-look][data-editor-simple]"));
    expect(simple).toContain("--editor-primary-shadow: none;");
    expect(simple).toContain('button[data-tone="primary"]:not(:focus-visible)');
    const components = "../../../../../../src/components/editor/";
    for (const file of ["ogl-base.css", "ogl-dialog.module.css", components + "ogl-modal/OglModal.module.css",
      components + "ogl-dialog/ogl-dialog.module.css", components + "tour/SpotlightTour.module.css",
      components + "WorkspaceTopBar.module.css"]) {
      const rules = readFileSync(join(__dirname, file), "utf8");
      expect(rules).toContain("box-shadow: var(--editor-primary-shadow, inset 0 1px 0 #fff2, 0 1px 4px #0001)");
      expect(rules).not.toContain("box-shadow: inset 0 1px 0 #fff2, 0 1px 4px #0001");
    }
  });

  it("switches transitions, animations and smooth scrolling off for reduced motion", () => {
    const block = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)"));
    expect(block).toContain("transition: none !important");
    expect(block).toContain("animation: none !important");
    expect(block).toContain("scroll-behavior: auto !important");
  });
});
