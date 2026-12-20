import { describe, expect, it } from "vitest";

import { adoptStyle } from "./adopted-style";
import { DEFAULT_VIEW, shellCss, shellPanelWidth, shellRailWidth } from "./shell-model";

/** A document with constructed stylesheets, as the browser has them (the test runs without a DOM). */
function fakeDocument() {
  class Sheet {
    css = "";
    replaceSync(css: string) { this.css = css; }
  }
  const doc = { adoptedStyleSheets: [] as Sheet[], defaultView: { CSSStyleSheet: Sheet } };
  return { doc: doc as unknown as Document, sheets: () => doc.adoptedStyleSheets.map((s) => s.css) };
}

describe("adoptStyle (WEB-CSP-INLINE-STIL)", () => {
  it("adds the rules to the document as a stylesheet, beside the ones it has, and takes them off again", () => {
    const { doc, sheets } = fakeDocument();
    const first = adoptStyle("a { color: red; }", doc);
    adoptStyle("b { color: blue; }", doc);
    expect(sheets()).toEqual(["a { color: red; }", "b { color: blue; }"]);
    first.set("a { color: green; }");
    expect(sheets()).toEqual(["a { color: green; }", "b { color: blue; }"]);
    first.remove();
    expect(sheets()).toEqual(["b { color: blue; }"]);
  });
  it("does nothing where there is no document or no constructed stylesheets", () => {
    expect(() => adoptStyle("a {}", undefined).remove()).not.toThrow();
    expect(() => adoptStyle("a {}", {} as Document).set("b {}")).not.toThrow();
  });
  it("gives the shell's first view both panels at the narrow width, so the sheet keeps its true size", () => {
    const { doc, sheets } = fakeDocument();
    adoptStyle(shellCss(DEFAULT_VIEW), doc);
    expect(sheets()[0]).toContain(`--rail-w: ${shellRailWidth("narrow")} `);
    expect(sheets()[0]).toContain(`--panel-w: ${shellPanelWidth("narrow")} `);
  });
});
