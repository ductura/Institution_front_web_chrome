import { describe, expect, it } from "vitest";
import { isIntro, pageLabel } from "@/components/editor/pages/page-label";
import { pageOfBreaks } from "../toc/SheetToc";
import { pageBreaks } from "./paged";
import { pageNumbers } from "./paged-plugin";

const intro = { numberStart: "intro", known: { numbering: true } } as const;

describe("numbered sheets", () => {
  it("recognises introduction headings, not references to an introduction", () => {
    for (const text of [" UVOD ", "1. Uvod", "I. Introduction", "Uvod i svrha rada"]) expect(isIntro(text)).toBe(true);
    for (const text of ["Sadržaj", "O uvodu", "Uvod u statistiku", "Uvod .... 5"]) expect(isIntro(text)).toBe(false);
  });

  it("starts a new page before the introduction, preserving room for the masthead", () => {
    const body = [
      { pos: 0, heading: false, height: 100 },
      { pos: 21, heading: true, height: 30, intro: true },
      { pos: 25, heading: false, height: 350 },
      { pos: 64, heading: false, height: 180 },
    ];
    const layout = pageBreaks(body, 500, { fromIntro: true, firstUsed: 120 });
    expect(layout).toEqual({ breaks: [{ pos: 21, page: 2, fill: 280 }, { pos: 64, page: 3, fill: 120 }],
      pages: 3, introPage: 2, endFill: 320 });
    const pages = pageNumbers(3, layout.introPage, { ...intro, romanFront: true }, true, true);
    expect(pages).toEqual({ toc: "I", labels: ["II", 1, 2] });
    const entry = pageOfBreaks({ ...layout, ...pages, align: "center" });
    expect([entry(0), entry(21), entry(64)]).toEqual(["II", 1, 2]);
    expect(pageBreaks(body, 500, { fromIntro: false, firstUsed: 120 }).breaks[0]?.pos).toBe(21);
    expect(pageBreaks(body, 1000, { fromIntro: false, firstUsed: 120 }).breaks).toEqual([]);
  });

  it("respects manual breaks and does not add a blank page at the introduction", () => {
    const blocks = [{ pos: 0, height: 50, heading: false, manual: true }, { pos: 1, height: 30, heading: true, intro: true }];
    const format = { firstUsed: 0, fromIntro: true };
    expect(pageBreaks(blocks, 500, format).pages).toBe(2);
    expect(pageBreaks(blocks, 500, { ...format, fromIntro: false }).pages).toBe(2);
    expect(pageBreaks(blocks.slice(1), 500, format).introPage).toBe(1);
  });

  it("distinguishes all pages, no rule, missing intro, and unnumbered preliminary pages", () => {
    expect(pageNumbers(3, 2, intro, false, false).labels).toEqual([null, 1, 2]);
    expect(pageNumbers(2, undefined, intro, true, true).labels).toEqual([null, null]);
    expect(pageNumbers(2, undefined, { ...intro, numberStart: "all" }, true, true)).toEqual({ toc: 2, labels: [3, 4] });
    expect(pageNumbers(2, undefined, { numberStart: "all", known: { numbering: false } }, true, true)).toEqual({ toc: null, labels: [1, 2] });
    expect(pageLabel(14, Infinity, true)).toBe("XIV");
  });
});
