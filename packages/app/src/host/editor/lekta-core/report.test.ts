// WEB-LEKTA-JEZGRA: the core runs Lekta's own analysis, so it must give what Lekta gives for the same work. Each case
// below is a Lekta test example (invented text) written twice: as the Word-style input Lekta's own tests use, and as an
// editor document through the adapter. Invented works only.
import { describe, expect, it } from "vitest";

import {
  analyzeRequiredSectionsStructure, detectHeadingStructure,
} from "../../../../../lekta/ductura/jezgra.mjs";
import {
  DOCUMENT_SCHEMA_VERSION_V3, textNode, type CanonicalDocumentV3, type CanonicalDocumentV4, type DocumentNodeV3, type NodeId,
} from "../../../../../editor-core/src/document/document/schema.ts";
import { lektaInputOf } from "./adapter";
import { checkAgainstRules } from "./report";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}` as NodeId;
const heading = (n: number, level: 1 | 2 | 3, text: string) => ({ type: "heading" as const, id: id(n), level, children: [textNode(text)] });
const para = (n: number, text: string) => ({ type: "paragraph" as const, id: id(n), children: [textNode(text)] });
const docOf = (...nodes: DocumentNodeV3[]): CanonicalDocumentV3 => ({ schemaVersion: DOCUMENT_SCHEMA_VERSION_V3, sources: [], nodes });
const item = (report: ReturnType<typeof checkAgainstRules>, name: string) => report.items.find((i) => i.id === name);

/** Lekta's own test form (required-sections-structure.test.ts): a body XML and the paragraph list. */
const lektaXml = (body: string) => `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}<w:sectPr/></w:body></w:document>`;
const lektaHeading = (text: string) => `<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>${text}</w:t></w:r></w:p>`;
const lektaPara = (text: string) => `<w:p><w:r><w:t>${text}</w:t></w:r></w:p>`;

describe("identity with Lekta", () => {
  it("required parts: a present Sažetak, a missing Abstract, as in Lekta's example", () => {
    const lekta = analyzeRequiredSectionsStructure({
      documentXml: lektaXml(`${lektaHeading("Sažetak")}${lektaPara("Tekst")}${lektaHeading("Uvod")}`),
      paragraphs: [{ index: 1, text: "Sažetak", headingLevel: 1 }, { index: 2, text: "Tekst" }, { index: 3, text: "Uvod", headingLevel: 1 }],
      profileRequiredSections: [{ key: "summary-hr", label: "Sažetak" }, { key: "abstract", label: "Abstract" }],
    });
    const doc = docOf(heading(1, 1, "Sažetak"), para(2, "Tekst"), heading(3, 1, "Uvod"));
    const ours = analyzeRequiredSectionsStructure({ ...lektaInputOf(doc), profileRequiredSections: [{ key: "summary-hr", label: "Sažetak" }, { key: "abstract", label: "Abstract" }] });
    expect(ours.candidates.map((c) => [c.kind, c.present])).toEqual(lekta.candidates.map((c) => [c.kind, c.present]));
    const report = checkAgainstRules(doc, { wordMin: null, wordMax: null, requiredSections: ["Sažetak", "Abstract"] });
    expect(item(report, "sections")).toEqual({ id: "sections", status: "deviation", values: { names: "Abstract" } });
  });

  it("required parts: a numbered heading `1. SAŽETAK` counts as present (Lekta's F3 case)", () => {
    const doc = docOf(heading(1, 1, "1. SAŽETAK"), para(2, "Tekst"));
    const report = checkAgainstRules(doc, { wordMin: null, wordMax: null, requiredSections: ["Sažetak"] });
    expect(item(report, "sections")?.status).toBe("ok");
  });

  it("headings: the levels Lekta reports for a skipped level are the ones reported", () => {
    const direct = detectHeadingStructure([
      { index: 1, text: "Uvod", headingLevel: 1 }, { index: 2, text: "Tekst o temi" }, { index: 3, text: "Detalj", headingLevel: 3 },
    ]);
    const doc = docOf(heading(1, 1, "Uvod"), para(2, "Tekst o temi"), heading(3, 3, "Detalj"));
    expect(detectHeadingStructure(lektaInputOf(doc).paragraphs.map((p) => ({ ...p })))).toEqual(direct);
    expect(item(checkAgainstRules(doc, null), "headings")).toMatchObject({ status: "deviation", values: { n: 2, levels: direct.warnings.length } });
  });
});

describe("checks", () => {
  const good = docOf(heading(1, 1, "Uvod"), para(2, "Izmišljeni tekst uvoda s nekoliko riječi."), heading(3, 2, "Metoda"), para(4, "Još nešto izmišljenog teksta."), heading(5, 1, "Literatura"), para(6, "Izmišljeni, I. (2020) Naslov."));

  it("is quiet for a work that follows the rules, and the list of sources is not scope", () => {
    const report = checkAgainstRules(good, { wordMin: 10, wordMax: 20, requiredSections: ["Uvod", "Literatura"] });
    expect(report.items.filter((i) => i.status === "deviation")).toEqual([]);
    expect(item(report, "scope")).toEqual({ id: "scope", status: "ok", values: { n: 10 } });
  });

  it("names a scope below, above, and the count alone when the faculty sets none", () => {
    expect(item(checkAgainstRules(good, { wordMin: 50, wordMax: null, requiredSections: [] }), "scope")).toMatchObject({ status: "deviation", values: { n: 10, min: 50 } });
    expect(item(checkAgainstRules(good, { wordMin: null, wordMax: 5, requiredSections: [] }), "scope")).toMatchObject({ status: "deviation", values: { n: 10, max: 5 } });
    expect(item(checkAgainstRules(good, null), "scope")).toEqual({ id: "scope", status: "note", values: { n: 10 } });
    expect(item(checkAgainstRules(good, null), "sections")?.status).toBe("none");
  });

  it("flags numbers typed by hand in some headings and not in others", () => {
    const mixed = docOf(heading(1, 1, "1. Uvod"), para(2, "Tekst."), heading(3, 1, "Metoda"), para(4, "Tekst."));
    expect(item(checkAgainstRules(mixed, null), "numbering")).toMatchObject({ status: "deviation", values: { manual: 1, bare: 1 } });
    expect(item(checkAgainstRules(good, null), "numbering")?.status).toBe("ok");
  });

  it("reads a bad or empty input as nothing to check, never as a crash", () => {
    const empty = checkAgainstRules(docOf(), { wordMin: 10, wordMax: null, requiredSections: ["Uvod"] });
    expect(item(empty, "headings")?.status).toBe("none");
    expect(item(empty, "scope")).toMatchObject({ status: "deviation", values: { n: 0, min: 10 } });
    expect(item(empty, "sections")).toMatchObject({ status: "deviation", values: { names: "Uvod" } });
    const odd = docOf(para(1, "<w:p>&amp; \u0000 \"' tekst"), heading(2, 1, "</w:body>"));
    expect(() => checkAgainstRules(odd, null)).not.toThrow();
  });
});

describe("tables and figures (document v4)", () => {
  const table = (n: number, title?: string) => ({ type: "table" as const, id: id(n), rows: [["a", "b"], ["1", "2"]], header: true, stripes: false, landscape: false, ...(title ? { title } : {}) });
  const image = (n: number, title?: string) => ({ type: "image" as const, id: id(n), widthPercent: 50, align: "center" as const, landscape: false, ...(title ? { title } : {}) });
  const v4 = (...nodes: unknown[]) => ({ schemaVersion: 4, sources: [], nodes } as unknown as CanonicalDocumentV4);

  it("counts a table or a figure without a caption, and passes ones that have it", () => {
    const bad = checkAgainstRules(v4(heading(1, 1, "Uvod"), table(2), image(3, "Prikaz")), null);
    expect(item(bad, "elements")).toMatchObject({ status: "deviation", values: { n: 2, missing: 1 } });
    const ok = checkAgainstRules(v4(heading(1, 1, "Uvod"), table(2, "Izmišljeni podaci"), image(3, "Prikaz")), null);
    expect(item(ok, "elements")).toEqual({ id: "elements", status: "ok", values: { n: 2 } });
  });

  it("gives the cells of a table the indexes Lekta's parser gives them", () => {
    const input = lektaInputOf(v4(table(1, "Podaci"), para(2, "Iza tablice.")));
    expect(input.paragraphs.map((p) => p.text)).toEqual(["Tablica 1. Podaci", "a", "b", "1", "2", "Iza tablice."]);
    expect(input.paragraphs.map((p) => p.index)).toEqual([1, 2, 3, 4, 5, 6]);
  });
});

describe("consistency", () => {
  it("is quiet for different chapter names, and names a mix of Croatian and English ones", () => {
    const hr = docOf(heading(1, 1, "Uvod"), para(2, "Tekst."), heading(3, 1, "Literatura"));
    expect(item(checkAgainstRules(hr, null), "consistency")?.status).toBe("ok");
    const mix = docOf(heading(1, 1, "Uvod"), para(2, "Tekst."), heading(3, 1, "Conclusion"));
    expect(item(checkAgainstRules(mix, null), "consistency")).toMatchObject({ status: "deviation", values: { n: 1, example: "Jezik naslova" } });
  });
  it("names the same label written two ways", () => {
    const doc = docOf(heading(1, 1, "Uvod"), para(2, "Vidi Tablica 1 i Tabela 2 u tekstu."), para(3, "Opet Tablica 3."));
    expect(item(checkAgainstRules(doc, null), "consistency")?.status).toBe("deviation");
  });
});
