/**
 * Lektina jezgra (src/core), koju čita editor, daje iste odgovore kao Lektina analiza .docx-a (src/analysis).
 * Lektin vlastiti test (tests/l1-core-identitet.test.ts) uz to čita .docx fixture koji se ne prenose, pa se ne može
 * pokrenuti ovdje; ovo su isti slučajevi bez njih.
 */
import { describe, expect, it } from "vitest";

import { manualTocCandidates } from '../src/analysis/field-integrity.ts';
import { detectHeadingStructure, headingNumberPrefix as lektaPrefix } from '../src/analysis/heading-structure.ts';
import { analyzeRequiredSectionsStructure } from '../src/analysis/required-sections-structure.ts';
import { aliasesOf, checkSections, headingNumberPrefix, levelWarnings, manualContents } from '../src/core/index.ts';

const PREFIXES = ["1. Uvod", "2.1 Metode", "2.1.3. Podatci", "IV. Rasprava", "I UVOD", "II PREGLED LITERATURE", "3) Zaključak", "Uvod", "Vidi prilog 3", "A. Prilog", "2019. godina", "  1.2   Razmaci", "12 Dvanaesto"];

describe("headingNumberPrefix", () => {
  it.each(PREFIXES)("gives Lekta's answer for %j", (text) => {
    expect(headingNumberPrefix(text)).toBe(lektaPrefix(text));
  });
});

describe("level warnings", () => {
  const SEQUENCES: number[][] = [[1, 2, 3], [1, 3], [2, 3, 1], [1, 2, 4, 4, 1], [3], [1, 1, 1], [2, 1, 2, 3, 5]];
  it.each(SEQUENCES.map((s) => [s.join(","), s] as const))("gives Lekta's warnings for levels %s", (_name, levels) => {
    const paragraphs = levels.map((level, i) => ({ index: i + 1, text: `Naslov ${i + 1}`, headingLevel: level }));
    const lekta = detectHeadingStructure(paragraphs).warnings.map((w) => ({ kind: w.kind, index: w.paragraphIndex }));
    const mine = levelWarnings(paragraphs.map((p) => ({ index: p.index, level: p.headingLevel })));
    expect(mine).toEqual(lekta);
  });
});

const xmlOf = (headings: string[]) => `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${
  headings.map((t) => `<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>${t}</w:t></w:r></w:p>`).join("")}<w:sectPr/></w:body></w:document>`;
// [Lekta profile key, the kind Lekta reports it as, the label]
const KINDS: readonly (readonly [string, string, string])[] = [["summary-hr", "summary-hr", "Sažetak"], ["abstract", "abstract", "Abstract"], ["kljucne-rijeci", "keywords-hr", "Ključne riječi"], ["keywords-en", "keywords-en", "Keywords"], ["originality-statement", "originality-statement", "Izjava o izvornosti"], ["appendices", "appendices", "Prilozi"]];

describe("required parts", () => {
  const DOCUMENTS: string[][] = [
    ["Sažetak", "Uvod"], ["1. SAŽETAK", "Uvod"], ["2.1 Sazetak"], ["I UVOD", "II PREGLED LITERATURE"], ["Sažetak", "Sažetak i ključne riječi"],
    ["Vidi prilog 3", "Ili prilozi", "Civil appendices"], ["Chapter 3 Abstract", "Keywords"], ["Poglavlje 2. Ključne riječi", "Prilozi", "Prilog A"],
    ["Izjava o izvornosti", "Izjava o akademskoj čestitosti"], ["Key words", "Ključne rijeci"], [],
  ];
  it.each(DOCUMENTS.map((d) => [d.join(" | ") || "(prazno)", d] as const))("agrees with Lekta on %s", (_name, headings) => {
    const lekta = analyzeRequiredSectionsStructure({
      documentXml: xmlOf(headings),
      paragraphs: headings.map((text, i) => ({ index: i + 1, text, headingLevel: 1 })),
      profileRequiredSections: KINDS.map(([key, , label]) => ({ key, label })),
    });
    const doc = { blocks: headings.map((text, index) => ({ index, kind: "heading" as const, text, level: 1 })) };
    const mine = checkSections(doc, KINDS.map(([, , label]) => label));
    const notFound = new Set(mine.flatMap((f) => (f.id === "sections-missing" ? String(f.values.names).split(", ") : f.id === "section-doubt" ? [String(f.values.name)] : [])));
    for (const [, kind, label] of KINDS) {
      const present = lekta.candidates.find((c) => c.kind === kind)?.present;
      expect(!notFound.has(label), `${label}`).toBe(present);
    }
  });
  it("uses Lekta's aliases for the built-in parts", () => {
    expect(aliasesOf("Sažetak")).toEqual(expect.arrayContaining(["sazetak", "summary"]));
    expect(aliasesOf("Uvod")).toEqual(["uvod"]);
  });
});

describe("typed contents", () => {
  const CASES: { text: string; level?: number }[][] = [
    [{ text: "Sadržaj" }, { text: "1. Uvod\t3" }, { text: "2. Metode ........ 5" }, { text: "Uvod", level: 1 }],
    [{ text: "Sadržaj" }, { text: "Uvod" }, { text: "Metode" }],
    [{ text: "Contents:" }, { text: "Methods…… 4" }, { text: "Tekst" }, { text: "Dalje\t7" }],
    [{ text: "Sadržaj" }, { text: "Uvod" }, { text: "1. Uvod\t3" }],
    [{ text: "Tekst" }],
  ];
  it.each(CASES.map((c, i) => [`case ${i + 1}`, c] as const))("agrees with Lekta on %s", (_name, lines) => {
    const lekta = manualTocCandidates(lines.map((l, i) => ({ index: i + 1, text: l.text, headingLevel: l.level ?? null })));
    const mine = manualContents({ blocks: lines.map((l, index) => ({ index, kind: l.level ? "heading" : "paragraph", text: l.text, ...(l.level ? { level: l.level } : {}) })) });
    expect(mine !== null).toBe(lekta.length > 0);
    // Lekta counts from 1 and points at the first entry line; the core points at the title, at or before it (lines that are not entries may sit between).
    if (mine && lekta[0]) expect(lekta[0].startParagraphIndex).toBeGreaterThanOrEqual(mine.block + 2);
  });
});
