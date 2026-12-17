import { describe, expect, it } from "vitest";

import { deriveChapters, NEUTRAL_CHAPTER_PROFILE, SKIP_FRONT_BACK_CHAPTER_PROFILE } from "./chapters";
import { isUnnumberedSection, sectionKeyOf } from "./section-key";
import { DOCUMENT_SCHEMA_VERSION, textNode, type CanonicalDocument, type DocumentNode, type HeadingLevel, type NodeId } from "./schema";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}` as NodeId;
const h = (n: number, level: HeadingLevel, text: string): DocumentNode => ({
  type: "heading",
  id: id(n),
  level,
  children: [textNode(text)],
});
const doc = (...nodes: DocumentNode[]): CanonicalDocument => ({ schemaVersion: DOCUMENT_SCHEMA_VERSION, nodes });

const WORK = doc(
  h(1, 2, "Sažetak"),
  h(2, 2, "Ključne riječi"),
  h(3, 2, "Sadržaj"),
  h(4, 2, "Uvod"),
  h(5, 3, "Cilj"),
  h(6, 4, "Pojam"),
  h(7, 2, "Metode"),
  h(8, 3, "Uzorak"),
  h(9, 2, "Zaključak"),
  h(10, 2, "Literatura"),
  h(11, 2, "Prilozi"),
);

describe("sectionKeyOf and isUnnumberedSection (sample work rules)", () => {
  it("names front and back matter, ignoring case, diacritics and a leading number", () => {
    expect(sectionKeyOf("Sažetak")).toBe("abstract");
    expect(sectionKeyOf("1. Sadržaj")).toBe("toc");
    expect(sectionKeyOf("Izjava o izvornosti")).toBe("declaration");
    expect(sectionKeyOf("Popis literature")).toBe("refs");
    expect(sectionKeyOf("Popis slika")).toBe("extra-popis slika");
  });
  it("skips only front and back matter, not the body", () => {
    for (const t of ["Izjava", "Sadržaj", "Naslovnica", "Sažetak", "Ključne riječi", "Literatura", "Zahvala", "Životopis", "Prilozi", "Dodaci", "Popis tablica"]) {
      expect(isUnnumberedSection(t), t).toBe(true);
    }
    for (const t of ["Uvod", "Metode", "Rezultati", "Zaključak", ""]) expect(isUnnumberedSection(t), t).toBe(false);
  });
});

describe("deriveChapters: front and back matter skipping", () => {
  it("numbers the body 1, 1.1, 1.1.1 and gives matter no number and no counter", () => {
    const chapters = deriveChapters(WORK, SKIP_FRONT_BACK_CHAPTER_PROFILE).chapters;
    expect(chapters.map((c) => c.number)).toEqual(["", "", "", "1", "1.1", "1.1.1", "2", "2.1", "3", "", ""]);
    expect(chapters[0]!.path).toEqual([]);
  });
  it("the default profile keeps the old behaviour: every heading is numbered", () => {
    const numbers = deriveChapters(WORK).chapters.map((c) => c.number);
    expect(numbers.slice(0, 4)).toEqual(["1", "2", "3", "4"]);
    expect(deriveChapters(WORK, NEUTRAL_CHAPTER_PROFILE)).toEqual(deriveChapters(WORK));
  });
  it("a skipped heading above the body does not shift the shallowest level", () => {
    const d = doc(h(1, 1, "Sažetak"), h(2, 2, "Uvod"), h(3, 3, "Cilj"));
    expect(deriveChapters(d, SKIP_FRONT_BACK_CHAPTER_PROFILE).chapters.map((c) => c.number)).toEqual(["", "1", "1.1"]);
  });
  it("a document of only matter yields empty numbers", () => {
    const d = doc(h(1, 2, "Sadržaj"), h(2, 2, "Literatura"));
    expect(deriveChapters(d, SKIP_FRONT_BACK_CHAPTER_PROFILE).chapters.map((c) => c.number)).toEqual(["", ""]);
  });
});
