// ED-133 (prototype pages.js): where the pages of the sheet begin, from the measured blocks and the page
// format of the faculty rules. Invented heights.
import { describe, expect, it } from "vitest";

import { derivePageFormat } from "../../../../../../src/components/editor/pages/page-format.ts";
import { pagedHr } from "./messages.hr";
import { geometryOf, pageBreaks, type Block } from "./paged";

const para = (pos: number, height: number): Block => ({ pos, height, heading: false });
const head = (pos: number, height: number): Block => ({ pos, height, heading: true });

describe("ED-POB-119: a paragraph's own page break settings", () => {
  const lined = (pos: number, count: number, more: Partial<Block> = {}): Block => ({
    pos, height: count * 20, heading: false,
    lines: () => Array.from({ length: count }, (_, j) => ({ top: j * 20, pos: pos + 1 + j * 10 })), ...more,
  });

  it("starts on a new page when asked, but never leaves an empty one", () => {
    expect(pageBreaks([para(0, 100), { ...para(10, 100), breakBefore: true }], 700).breaks).toEqual([{ pos: 10, page: 2 }]);
    expect(pageBreaks([{ ...para(0, 100), breakBefore: true }, para(10, 100)], 700).breaks).toEqual([]);
    const manual: Block = { pos: 10, height: 0, heading: false, manual: true };
    expect(pageBreaks([para(0, 100), manual, { ...para(11, 100), breakBefore: true }, para(20, 10)], 700).breaks).toHaveLength(1);
  });

  it("never leaves a heading at the foot when a kept run is longer than a page", () => {
    const kept = (pos: number, height: number, more: Partial<Block> = {}): Block => ({ ...para(pos, height), keepNext: true, ...more });
    const run = [kept(0, 200), kept(200, 200), kept(400, 200), kept(600, 30, { heading: true }), kept(610, 200), para(620, 100)];
    expect(pageBreaks(run, 700).breaks[0]).toEqual({ pos: 600, page: 2 });
  });

  it("takes a paragraph kept with the next one over together with it", () => {
    expect(pageBreaks([para(0, 600), { ...para(10, 50), keepNext: true }, para(20, 300)], 700).breaks).toEqual([{ pos: 10, page: 2 }]);
  });

  it("does not hold a paragraph back for a following one that starts its own page", () => {
    expect(pageBreaks([para(0, 600), { ...para(10, 50), keepNext: true }, { ...para(20, 300), breakBefore: true }], 700).breaks)
      .toEqual([{ pos: 20, page: 2 }]);
  });

  it("lets a single line stay when widow control is off", () => {
    expect(pageBreaks([para(0, 680), lined(10, 10)], 700).breaks).toEqual([{ pos: 10, page: 2 }]);
    expect(pageBreaks([para(0, 680), lined(10, 10, { loose: true })], 700).breaks).toEqual([{ pos: 21, page: 2, inline: true }]);
  });
});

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

  // ED-PAPIR-WORD: a paragraph of `count` lines, 20 px each, line j starting at position pos + 1 + j * 10.
  const text = (pos: number, count: number): Block => ({
    pos, height: count * 20, heading: false,
    lines: () => Array.from({ length: count }, (_, j) => ({ top: j * 20, pos: pos + 1 + j * 10 })),
  });

  it("cuts a long paragraph between its lines instead of moving it whole", () => {
    // 600 px used, 100 px left: five of the ten lines fit, the other five go on the next page.
    expect(pageBreaks([para(0, 600), text(10, 10)], 700)).toEqual({
      breaks: [{ pos: 61, page: 2, inline: true }],
      pages: 2,
    });
  });

  it("keeps two lines at least on each page (widows and orphans)", () => {
    // 30 px left holds one line only: the whole paragraph moves rather than leaving one line behind.
    expect(pageBreaks([para(0, 670), text(10, 10)], 700).breaks).toEqual([{ pos: 10, page: 2 }]);
    // 160 px left would take eight of nine lines; one would stay alone, so only seven go on the first page.
    expect(pageBreaks([para(0, 540), text(10, 9)], 700).breaks).toEqual([{ pos: 81, page: 2, inline: true }]);
  });

  it("cuts a paragraph longer than a page as many times as it needs", () => {
    const { breaks, pages } = pageBreaks([text(0, 80)], 700);
    expect(breaks).toEqual([{ pos: 351, page: 2, inline: true }, { pos: 701, page: 3, inline: true }]);
    expect(pages).toBe(3);
  });

  it("keeps a heading with the first two lines of a long paragraph after it", () => {
    // 600 + 50 leaves 50 px: two lines fit, so the heading stays on the first page and the text begins under it.
    expect(pageBreaks([para(0, 600), head(10, 50), text(20, 30)], 700).breaks).toEqual([{ pos: 41, page: 2, inline: true }]);
    // 30 px under the heading is one line only: the heading goes over with the text.
    expect(pageBreaks([para(0, 620), head(10, 50), text(20, 30)], 700).breaks[0]).toEqual({ pos: 10, page: 2 });
  });

  it("keeps a heading with two lines even when its paragraph spans several sheets", () => {
    const moved = pageBreaks([para(0, 620), head(10, 50), text(20, 80)], 700);
    expect(moved.breaks[0]).toEqual({ pos: 10, page: 2 });
    expect(moved.breaks[1]).toEqual({ pos: 341, page: 3, inline: true });
    const stays = pageBreaks([para(0, 610), head(10, 50), text(20, 80)], 700);
    expect(stays.breaks[0]).toEqual({ pos: 41, page: 2, inline: true });
  });

  it("moves the first heading past a tall masthead and still splits its paragraph", () => {
    const blocks = [{ ...head(0, 50), intro: true }, text(10, 80)];
    const layout = { firstUsed: 630, fromIntro: true };
    const moved = pageBreaks(blocks, 700, layout);
    expect(moved.introPage).toBe(2);
    expect(moved.breaks).toEqual([
      { pos: 0, page: 2, fill: 70 },
      { pos: 331, page: 3, fill: 10, inline: true },
      { pos: 681, page: 4, fill: 0, inline: true },
    ]);
    const stays = pageBreaks(blocks, 700, { ...layout, firstUsed: 610 });
    expect(stays.introPage).toBe(1);
    expect(stays.breaks[0]).toEqual({ pos: 31, page: 2, fill: 0, inline: true });
  });

  it("moves an opening paragraph when the masthead leaves just one line", () => {
    const layout = { firstUsed: 670, fromIntro: false };
    const next = { pos: 0, page: 2, fill: 30 };
    expect(pageBreaks([text(0, 1)], 700, layout).breaks).toEqual([]);
    // A three-line paragraph cannot split into two valid fragments even when two lines fit.
    expect(pageBreaks([text(0, 3)], 700, { ...layout, firstUsed: 650 }).breaks)
      .toEqual([{ ...next, fill: 50 }]);
    expect(pageBreaks([text(0, 80)], 700, layout).breaks).toEqual([
      next, { pos: 351, page: 3, fill: 0, inline: true }, { pos: 701, page: 4, fill: 0, inline: true },
    ]);
  });

  it("keeps at least two lines of an opening paragraph per fragment as the sheet reflows", () => {
    for (const scale of [0.47, 1, 1.375]) {
      for (const count of [2, 3, 4, 5, 35, 36, 37, 71, 72, 80]) {
        for (const remaining of [0, 1, 2, 3, 5, 34, 35]) {
          const block = text(0, count);
          const lines = block.lines!().map((line) => ({ ...line, top: line.top * scale }));
          const resized = { ...block, height: block.height * scale, lines: () => lines };
          const result = pageBreaks([resized], 700 * scale, { firstUsed: (35 - remaining) * 20 * scale, fromIntro: false });
          const starts = [0, ...result.breaks.map((b) => b.inline ? (b.pos - 1) / 10 : 0), count];
          for (let i = 0; i < result.pages; i++) {
            const length = starts[i + 1]! - starts[i]!;
            const capacity = i === 0 ? remaining : 35;
            expect(length).toBeLessThanOrEqual(capacity);
            const minimum = count < 4 ? count : 2;
            if (i === 0 && remaining < minimum) expect(length).toBe(0);
            else expect(length).toBeGreaterThanOrEqual(2);
          }
        }
      }
    }
  });

  it("does not add an empty sheet if two opening lines cannot fit even without the masthead", () => {
    expect(pageBreaks([text(0, 4)], 30, { firstUsed: 5, fromIntro: false }).breaks).toEqual([]);
  });

  it("does not create an empty opening page for a group too tall for even a fresh page", () => {
    const blocks = [head(0, 50), para(10, 800)];
    expect(pageBreaks(blocks, 700, { firstUsed: 30, fromIntro: false }).breaks).toEqual([]);
  });

  it("moves a heading and its subheading together and respects an explicit introduction boundary", () => {
    const blocks = [para(0, 610), head(10, 40), head(20, 30), text(30, 8)];
    expect(pageBreaks(blocks, 700).breaks).toEqual([{ pos: 10, page: 2 }]);
    const intro = { ...head(20, 30), intro: true };
    const layout = pageBreaks([para(0, 610), head(10, 40), intro, text(30, 8)], 700, { firstUsed: 0, fromIntro: true });
    expect(layout.breaks).toEqual([{ pos: 20, page: 2, fill: 50 }]);
    expect(layout.introPage).toBe(2);
  });

  it("does not invent a final sheet for separators after the last block", () => {
    const marker = (pos: number) => ({ ...para(pos, 20), manual: true });
    const settings = { firstUsed: 0, fromIntro: true };
    const blocks = [para(0, 100), marker(10), { ...head(11, 40), intro: true }, para(20, 60)];
    expect(pageBreaks(blocks, 700, settings).introPage).toBe(2);
    const trailing = pageBreaks([...blocks, marker(30), marker(31)], 700, settings);
    expect(trailing).toEqual({ ...pageBreaks(blocks, 700, settings), endFill: 560 });
    expect(pageBreaks([marker(0), marker(1)], 700).pages).toBe(1);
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

// EF-265: a table or a figure has no lines to split, so the heading above it goes over with it.
describe("a heading before a block that cannot be split", () => {
  it("moves with the table that does not fit under it", () => {
    const { breaks } = pageBreaks([para(0, 700), head(10, 40), para(20, 300)], 1000);
    expect(breaks.map((b) => b.pos)).toEqual([10]);
  });
});
