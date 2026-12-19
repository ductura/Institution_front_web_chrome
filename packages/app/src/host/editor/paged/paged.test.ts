// ED-133 (prototype pages.js): where the pages of the sheet begin, from the measured blocks and the page
// format of the faculty rules. Invented heights.
import { describe, expect, it } from "vitest";

import { derivePageFormat } from "../../../../../../src/components/editor/pages/page-format.ts";
import { pagedHr } from "./messages.hr";
import { geometryOf, pageBreaks, type Block } from "./paged";

const para = (pos: number, height: number): Block => ({ pos, height, heading: false });
const head = (pos: number, height: number): Block => ({ pos, height, heading: true });

describe("pageBreaks", () => {
  it("keeps everything on one page while it fits", () => {
    expect(pageBreaks([para(0, 300), para(10, 300)], 700)).toEqual({ breaks: [], pages: 1 });
  });

  it("begins a page before the first block that does not fit", () => {
    expect(pageBreaks([para(0, 300), para(10, 300), para(20, 300), para(30, 300)], 700)).toEqual({
      breaks: [{ pos: 20, page: 2 }],
      pages: 2,
    });
  });

  it("takes a heading at the foot of a page over with the text after it", () => {
    expect(pageBreaks([para(0, 600), head(10, 50), para(20, 300)], 700).breaks).toEqual([{ pos: 10, page: 2 }]);
  });

  it("keeps the first heading with an oversized paragraph rather than isolating it", () => {
    const { breaks } = pageBreaks([para(0, 690), head(10, 50), para(20, 800)], 700);
    expect(breaks).toEqual([{ pos: 10, page: 2 }]);
  });

  it("extends an oversized atomic block without counting invisible page numbers", () => {
    expect(pageBreaks([para(0, 100), para(10, 1500), para(20, 100)], 700)).toEqual({
      breaks: [{ pos: 10, page: 2 }, { pos: 20, page: 3 }],
      pages: 3,
    });
  });

  it("draws one page when there is no measure", () => {
    expect(pageBreaks([para(0, 100)], 0)).toEqual({ breaks: [], pages: 1 });
  });
});

describe("geometryOf", () => {
  it("scales the A4 page and the faculty's font to the drawn text width", () => {
    const format = derivePageFormat({ font: "Times New Roman", size: 12, spacing: 1.5, manualChecks: [] });
    const g = geometryOf(format, 16 * 40);
    expect(g.px).toBeCloseTo(40);
    expect(g.textHeight).toBeCloseTo((29.7 - 5) * 40);
    expect(g.fontSize).toBeCloseTo(12 * 0.03528 * 40);
    expect(g.lineHeight).toBe(1.725);
    expect(g.font.startsWith('"Times New Roman", "Liberation Serif"')).toBe(true);
  });

  it("takes Word's single line and a metric-compatible fallback from the faculty's font", () => {
    const g = (font: string) => geometryOf(derivePageFormat({ font, size: 11, spacing: 1, manualChecks: [] }), 640);
    expect(g("Calibri").lineHeight).toBe(1.22);
    expect(g("Calibri").font).toBe('"Calibri", "Carlito", sans-serif');
    expect(g("Arial").font).toContain('"Liberation Sans"');
    expect(g("Verdana").font).toContain("sans-serif");
    expect(g("Garamond").font).toContain("serif");
    expect(g("Garamond").lineHeight).toBe(1.15);
  });
});

describe("messages", () => {
  it("speaks as the prototype does", () => {
    expect(pagedHr.menu).toBe("List podijeljen na stranice");
    expect(pagedHr.on).toBe("Prikazani su razmaci između stranica.");
    expect(pagedHr.off).toBe("List je opet u jednom komadu.");
  });
});
