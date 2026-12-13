import { describe, expect, it } from "vitest";

import { chapterOfParagraph, chaptersOf, keepKnown, loadReading, nextUnread, placeBookmark, readingKey, saveReading, toggleRead, totalWords, EMPTY_READING } from "./model";

// Invented text only.
const BLOCKS = [
  { id: "p0", heading: false, text: "Uvodna rečenica prije prvog naslova." },
  { id: "h1", heading: true, text: "Prvo poglavlje" },
  { id: "p1", heading: false, text: "Prvi odlomak ima pet riječi." },
  { id: "h1a", heading: true, text: "Potpoglavlje" },
  { id: "p2", heading: false, text: "Drugi odlomak." },
  { id: "h2", heading: true, text: "Drugo poglavlje" },
  { id: "p3", heading: false, text: "Treći odlomak ima ukupno šest riječi." },
  { id: "e", heading: false, text: "   " },
] as const;
const OUTLINE = [
  { id: "h1", level: 1, text: "Prvo poglavlje" }, { id: "h1a", level: 2, text: "Potpoglavlje" }, { id: "h2", level: 1, text: "Drugo poglavlje" },
] as const;

describe("chaptersOf", () => {
  const chapters = chaptersOf(BLOCKS, OUTLINE, "Uvod");
  it("starts a chapter at every top heading and keeps text before the first as a lead chapter", () => {
    expect(chapters.map((c) => c.title)).toEqual(["Uvod", "Prvo poglavlje", "Drugo poglavlje"]);
    expect(chapters.map((c) => c.index)).toEqual([0, 1, 2]);
  });
  it("keeps subheadings inside their chapter and counts words without headings or empty blocks", () => {
    expect(chapters[1]?.sub).toEqual([{ id: "h1a", title: "Potpoglavlje" }]);
    expect(chapters[1]?.words).toBe(5 + 2);
    expect(totalWords(chapters)).toBe(5 + 7 + 6);
  });
  it("uses the least heading level as the chapter level when there is no level 1", () => {
    const out = chaptersOf([{ id: "a", heading: true, text: "A" }, { id: "t", heading: false, text: "x y" }], [{ id: "a", level: 2, text: "A" }], "Uvod");
    expect(out.map((c) => c.title)).toEqual(["A"]);
  });
  it("gives no chapters for no blocks", () => expect(chaptersOf([], [], "Uvod")).toEqual([]));
  it("finds the chapter of a paragraph", () => {
    expect(chapterOfParagraph(chapters, "p2")).toBe(1);
    expect(chapterOfParagraph(chapters, "h2")).toBe(2);
    expect(chapterOfParagraph(chapters, "nema")).toBe(-1);
  });
});

describe("reading state", () => {
  const chapters = chaptersOf(BLOCKS, OUTLINE, "Uvod");
  it("toggles read marks in chapter order", () => {
    const a = toggleRead(toggleRead(EMPTY_READING, chapters, "h2"), chapters, "h1");
    expect(a.read).toEqual(["h1", "h2"]);
    expect(toggleRead(a, chapters, "h1").read).toEqual(["h2"]);
  });
  it("remembers exactly one paragraph and clears it when set again", () => {
    const a = placeBookmark(EMPTY_READING, "p2");
    expect(a.at).toBe("p2");
    expect(placeBookmark(placeBookmark(a, "p3"), "p3").at).toBeNull();
  });
  it("drops ids a changed version no longer has", () => {
    expect(keepKnown({ read: ["h1", "gone"], at: "gone" }, chapters)).toEqual({ read: ["h1"], at: null });
    expect(keepKnown({ read: [], at: "p3" }, chapters).at).toBe("p3");
  });
  it("points at the first unread chapter, or the last when all are read", () => {
    expect(nextUnread(chapters, { read: ["lead"], at: null })).toBe(1);
    expect(nextUnread(chapters, { read: chapters.map((c) => c.id), at: null })).toBe(2);
  });
  it("round-trips through a store and survives broken data", () => {
    const data = new Map<string, string>();
    const store = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
    const key = readingKey("rad-a", 3);
    saveReading(store, key, { read: ["h1"], at: "p2" });
    expect(loadReading(store, key)).toEqual({ read: ["h1"], at: "p2" });
    data.set(key, "{oops");
    expect(loadReading(store, key)).toEqual(EMPTY_READING);
    expect(loadReading(null, key)).toEqual(EMPTY_READING);
    expect(readingKey("rad-a", 3)).not.toBe(readingKey("rad-a", 4));
  });
});
