import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { SheetTocBox, tocCaption } from "./SheetToc";

describe("the caption of the table of contents on the sheet (prototype .tkind)", () => {
  it("joins the kind and the institution as the prototype does (features.js `.tkind`)", () => {
    expect(tocCaption("Završni rad", "Fakultet političkih znanosti")).toBe("Završni rad · Fakultet političkih znanosti");
  });
  it("is only the kind when the institution is null, and nothing when both are missing", () => {
    expect(tocCaption("Završni rad", null)).toBe("Završni rad");
    expect(tocCaption(undefined, "Fakultet")).toBe("Fakultet");
    expect(tocCaption(undefined, null)).toBeNull();
  });
  it("draws the caption above the title, and no caption element without one", () => {
    const withCaption = renderToStaticMarkup(createElement(SheetTocBox, { lines: [], onSelect: () => {}, caption: "Esej · Ustanova" }));
    expect(withCaption).toContain("Esej · Ustanova");
    expect(withCaption.indexOf("Esej · Ustanova")).toBeLessThan(withCaption.indexOf("Sadržaj</h2>"));
    const without = renderToStaticMarkup(createElement(SheetTocBox, { lines: [], onSelect: () => {} }));
    expect(without).not.toContain("Ustanova");
  });
  it("ends with the line to Literatura before the note (prototype `jumpBib`)", () => {
    const html = renderToStaticMarkup(createElement(SheetTocBox, { lines: [], onSelect: () => {} }));
    expect(html.indexOf(">Literatura<")).toBeGreaterThan(-1);
    expect(html.indexOf(">Literatura<")).toBeLessThan(html.indexOf("Složeno iz naslova i opisa prikaza."));
  });
});
