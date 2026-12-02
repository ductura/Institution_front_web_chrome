import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { SheetTocBox, tocCaption } from "./SheetToc";

describe("the caption of the table of contents on the sheet (prototype .tkind)", () => {
  it("joins the kind and the institution with a comma", () => {
    expect(tocCaption("Završni rad", "Fakultet političkih znanosti")).toBe("Završni rad, Fakultet političkih znanosti");
  });
  it("is only the kind when the institution is null, and nothing when both are missing", () => {
    expect(tocCaption("Završni rad", null)).toBe("Završni rad");
    expect(tocCaption(undefined, "Fakultet")).toBe("Fakultet");
    expect(tocCaption(undefined, null)).toBeNull();
  });
  it("never uses a middle dot", () => {
    expect(tocCaption("Esej", "Ustanova")).not.toContain("·");
  });
  it("draws the caption under the title, and no caption element without one", () => {
    const withCaption = renderToStaticMarkup(createElement(SheetTocBox, { lines: [], onSelect: () => {}, caption: "Esej, Ustanova" }));
    expect(withCaption).toContain("Esej, Ustanova");
    const without = renderToStaticMarkup(createElement(SheetTocBox, { lines: [], onSelect: () => {} }));
    expect(without).not.toContain("Ustanova");
  });
});
