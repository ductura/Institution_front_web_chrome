import { describe, expect, it } from "vitest";

import { newWorkSkeletonMessages } from "../skeleton/messages.hr";
import { skeletonParts } from "../skeleton/new-work-skeleton";
import { countWords, countWorkWords, estimatePages, mainBlocks, readingMinutes } from "./word-count";

const p = (text: string) => ({ type: "paragraph", content: [{ type: "text", text }] });

describe("countWords", () => {
  it("does not split on hyphens or apostrophes inside a word", () => {
    expect(countWords("dobro-poznat pisac")).toBe(2);
    expect(countWords("it's fine")).toBe(2);
    expect(countWords("o’Neill")).toBe(1);
  });
  it("counts numbers and Croatian letters, and nothing for empty or punctuation", () => {
    expect(countWords("šđčćž 2024")).toBe(2);
    expect(countWords("")).toBe(0);
    expect(countWords(" - ... ")).toBe(0);
  });
});

describe("mainBlocks", () => {
  const h = (level: number, text: string) => ({ type: "heading", attrs: { level }, content: [{ type: "text", text }] });

  it("leaves the skeleton's declaration, abstract, key words and literature out, and keeps its chapters", () => {
    const blocks = skeletonParts(null).map((part) => part.type === "heading" ? h(part.level, part.text)
      : part.type === "paragraph" ? p(part.text) : { type: "pageBreak" });
    const kept = mainBlocks(blocks).flatMap((b) => "content" in b && b.type === "paragraph" ? [b.content![0]!.text] : []);
    expect(kept).toEqual(["Uvod", "Razrada", "Zaključak"].map((title) => newWorkSkeletonMessages.hints.chapter(title)));
  });

  it("skips a section with its subsections, numbered or not, up to the next heading of its level", () => {
    const blocks = [h(1, "Naslov rada"), h(2, "7. Literatura"), p("a"), h(3, "Knjige"), p("b"), h(2, "Izvori financiranja"), p("c")];
    expect(countWorkWords(mainBlocks(blocks)).words).toBe(1);
  });
});

describe("countWorkWords", () => {
  it("leaves out headings, generated parts and references", () => {
    const r = countWorkWords([
      { type: "heading", content: [{ type: "text", text: "Uvod u rad" }] },
      p("jedan dva tri"),
      { type: "paragraph", attrs: { generated: true }, content: [{ type: "text", text: "sadržaj sadržaj" }] },
      { type: "paragraph", attrs: { chapter: "refs" }, content: [{ type: "text", text: "literatura literatura" }] },
    ]);
    expect(r.words).toBe(3);
    expect(r.chars).toBe("jedan dva tri".length);
  });
  it("measures only the main text with and without whitespace, not paragraph breaks", () => {
    const result = countWorkWords([p("A\u00a0B\t"), p("Č 😀"), { ...p("excluded"), attrs: { chapter: "refs" } }], [p("nota")]);
    expect(result).toMatchObject({ chars: 7, compactChars: 4, footnoteWords: 1 });
  });
  it("uses spaces in both publishing units without rounding partial units", () => {
    expect(countWorkWords([p("a ".repeat(900))])).toMatchObject({ cards: 1, authorSheets: 0.06 });
    expect(countWorkWords([p("ž".repeat(30000))]).authorSheets).toBe(1);
    expect(countWorkWords([])).toMatchObject({ chars: 0, compactChars: 0, cards: 0, authorSheets: 0 });
  });
  it("adds the words of the footnotes", () => {
    const r = countWorkWords([p("jedan dva")], [p("bilješka jedna"), p("druga")]);
    expect(r.words).toBe(5);
    expect(r.footnoteWords).toBe(3);
  });
  it("is zero for an empty work", () => {
    expect(countWorkWords([]).words).toBe(0);
  });
});

describe("the list of sources under any of its names", () => {
  const h = (text: string) => ({ type: "heading", attrs: { level: 1 }, content: [{ type: "text", text }] });
  it("is left out of the main text", () => {
    for (const name of ["Literatura", "Popis literature", "Izvori", "5. Izvori:", "Popis izvora", "Izvori i literatura", "Literatura i izvori", "Bibliografija", "References", "Bibliography."]) {
      expect(countWorkWords(mainBlocks([p("jedan dva"), h(name), p("Horvat, A. (2020).")])).words, name).toBe(2);
    }
  });
  it("keeps a chapter that only starts with such a word", () => {
    expect(countWorkWords(mainBlocks([h("Izvori energije"), p("jedan dva")])).words).toBe(2);
  });
});

describe("reading time and pages", () => {
  it("reads 210 words a minute", () => {
    expect(readingMinutes(2100)).toBe(10);
    expect(readingMinutes(2101)).toBe(11);
  });
  it("uses 300 words a page unless a faculty profile says otherwise", () => {
    expect(estimatePages(0)).toBe(1);
    expect(estimatePages(300)).toBe(1);
    expect(estimatePages(301)).toBe(2);
    expect(estimatePages(700, 350)).toBe(2);
    expect(estimatePages(700, null)).toBe(3);
    expect(estimatePages(700, 0)).toBe(3);
  });
});
