import { describe, expect, it } from "vitest";
import { acceptPdf, checkPage, checkSelection, cleanSelection, layerBox, needsSpaceBetween, noteDraft, PDF_MAX_BYTES, QUOTE_MAX } from "./reader-model";

describe("cleanSelection", () => {
  it("joins words split at a line end and collapses breaks", () => {
    expect(cleanSelection("  demo-\nkracija je\n\n  oblik   vlasti ")).toBe("demokracija je oblik vlasti");
  });
  it("keeps a real hyphen before a capital or a space", () => {
    expect(cleanSelection("Bosna-\nHercegovina")).toBe("Bosna- Hercegovina");
  });
});

describe("checkSelection", () => {
  it("accepts a quote", () => expect(checkSelection("Vlast je narodna.")).toEqual({ kind: "ready", quote: "Vlast je narodna." }));
  it("refuses an empty or numeric selection", () => {
    expect(checkSelection("   ").kind).toBe("empty");
    expect(checkSelection("12 34").kind).toBe("empty");
  });
  it("refuses a too long selection", () => expect(checkSelection("a".repeat(QUOTE_MAX + 1)).kind).toBe("tooLong"));
  it("refuses text the document cannot hold", () => expect(checkSelection("riječ \u0000 riječ").kind).not.toBe("ready"));
});

describe("checkPage and noteDraft", () => {
  it("separates missing, invalid and ready pages", () => {
    expect(checkPage("  ").kind).toBe("missing");
    expect(checkPage("14")).toEqual({ kind: "ready", page: "14" });
    expect(checkPage("14\u0000").kind).toBe("invalid");
  });
  it("saves the page with the quote, or the quote alone without a page", () => {
    expect(noteDraft("citat", " 14 ")).toEqual({ quote: "citat", page: "14", note: null });
    expect(noteDraft("citat", "")).toEqual({ quote: "citat", page: null, note: null });
  });
});

describe("acceptPdf and layerBox", () => {
  it("accepts only a PDF of a bearable size", () => {
    expect(acceptPdf({ type: "application/pdf", name: "a.pdf", size: 10 })).toBe("ok");
    expect(acceptPdf({ type: "", name: "a.PDF", size: 10 })).toBe("ok");
    expect(acceptPdf({ type: "image/png", name: "a.png", size: 10 })).toBe("notPdf");
    expect(acceptPdf({ type: "application/pdf", name: "a.pdf", size: PDF_MAX_BYTES + 1 })).toBe("tooBig");
  });
  it("scales a run to CSS pixels", () => {
    expect(layerBox({ str: "x", x: 20, y: 40, width: 100, height: 10 }, 2)).toEqual({ x: 10, y: 20, width: 50, height: 5 });
  });
});

describe("needsSpaceBetween", () => {
  const run = (str: string, x: number, width: number, y = 40) => ({ str, x, y, width, height: 20 });
  it("keeps a word split over two touching runs together", () => {
    expect(needsSpaceBetween(run("narod", 20, 50), run("na", 70, 20))).toBe(false);
  });
  it("separates words with a visible gap or on another line", () => {
    expect(needsSpaceBetween(run("Vlast je", 20, 80), run("narodna.", 110, 80))).toBe(true);
    expect(needsSpaceBetween(run("kraj", 300, 40), run("početak", 20, 60, 70))).toBe(true);
  });
  it("adds nothing at a hyphen, a space or punctuation", () => {
    expect(needsSpaceBetween(run("Bosna-", 20, 50), run("Hercegovina", 110, 80))).toBe(false);
    expect(needsSpaceBetween(run("riječ ", 20, 50), run("druga", 110, 40))).toBe(false);
    expect(needsSpaceBetween(run("riječ", 20, 50), run(" druga", 110, 40))).toBe(false);
    expect(needsSpaceBetween(run("riječ", 20, 50), run(",", 110, 5))).toBe(false);
  });
});