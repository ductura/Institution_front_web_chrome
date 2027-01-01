import { describe, expect, it } from "vitest";

import { SOURCE_TYPES_V5, type CanonicalDocumentV5, type DocumentSourceV5, type SourceTypeV5 } from "../../../../../editor-core/src/document/document/schema.ts";
import { validateDocumentV5 } from "../../../../../editor-core/src/document/document/validate-v4.ts";
import type { CanonicalDocumentV4 } from "../../../../../editor-core/src/document/document/index.ts";
import { toBibtex, toCslJson, toRis } from "../bibliography/student/export-refs";
import { citationStyleOf } from "../citation-styles/catalog";
import { buildTex } from "./latex";
import { buildLatexPackage, citationsFor } from "./latex-export-menu";

// Every name, title and source here is sample data. A type the schema gains has no sample below, so this file stops
// building until the export knows it.
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const person = (family: string) => ({ kind: "person", family, given: "Ana" }) as const;
const full = { authors: [person("Probic")], year: 2020 };

const SAMPLES: Record<SourceTypeV5, Partial<DocumentSourceV5>> = {
  book: { ...full, place: "Zagreb", publisher: "Naklada Proba", edition: "2. dopunjeno", series: "Ogledni niz", translator: [person("Prevodic")], isbn: "9789530000001", pages: "300" },
  article: { ...full, journal: "Ogledni casopis", volume: "4", issue: "2", pages: "11-19", doi: "10.1234/ogled" },
  chapter: { ...full, bookTitle: "Ogledni zbornik", editors: [person("Uredic")], place: "Split", publisher: "Naklada Proba", pages: "5-9" },
  web: { ...full, url: "https://example.org/a", accessed: "2021-02-03" },
  thesis: { ...full, institution: "Ogledni fakultet", thesisKind: "graduate", place: "Rijeka" },
  legislation: { gazette: "Ogledno glasilo", gazetteIssue: "7/2020", celex: "32020R0001", eli: "https://example.org/eli/ogled/1" },
  caseLaw: { court: "Ogledni sud", caseNumber: "P-1/2020", decisionDate: "2020-05-06", ecli: "ECLI:HR:OGS:2020:1" },
  archival: { archive: "Ogledni arhiv", collection: "Ogledna zbirka", signature: "OA-12" },
  standard: { standardNumber: "OGN 123", publisher: "Ogledni zavod" },
  patent: { patentNumber: "OG1234", office: "Ogledni ured" },
  dataset: { repository: "Ogledni repozitorij", version: "2.1" },
  software: { publisher: "Naklada Proba", version: "3.0" },
  interview: { interviewer: [person("Ispitic")], interviewDate: "2020-07-08" },
  artwork: { medium: "ulje na platnu", holder: "Ogledni muzej" },
  audiovisual: { medium: "film", publisher: "Ogledni studio", duration: "01:30:00" },
};

const sourceOf = (type: SourceTypeV5, n = 900, fields = SAMPLES[type]) =>
  ({ id: id(n), type, title: "Ogledni naslov", ...fields }) as DocumentSourceV5;
const docOf = (sources: DocumentSourceV5[], children: unknown[] = [{ type: "citation", sourceId: sources[0]!.id }]) =>
  ({ schemaVersion: 5, sources, nodes: [{ type: "paragraph", id: id(1), children }] }) as unknown as CanonicalDocumentV5;
const texOf = (doc: CanonicalDocumentV5) => buildTex(doc as unknown as CanonicalDocumentV4,
  { title: "Ogled", citations: citationsFor(doc, citationStyleOf("apa")!) });

/** Every value a source stores, as an export carries it: names by family name, a thesis kind by its name, pages in parts. */
const shown = (source: DocumentSourceV5) => Object.entries(source).flatMap(([key, value]) => {
  if (key === "id" || key === "type") return [];
  if (key === "thesisKind") return ["Diplomski rad"];
  if (key === "pages") return String(value).split("-");
  // A date is written as recorded or as its parts.
  if (key === "accessed" || key === "decisionDate") return [String(value).slice(0, 4)];
  return Array.isArray(value) ? value.map((a) => (a as { family: string }).family) : [String(value)];
});
const NOTHING = /undefined|NaN|\[object|\bnull\b/;

describe.each(SOURCE_TYPES_V5)("source type %s is exported", (type) => {
  const source = sourceOf(type);

  it("keeps every stored field in BibTeX, RIS and CSL JSON", () => {
    expect(validateDocumentV5(docOf([source]))).toEqual(expect.objectContaining({ ok: true }));
    for (const text of [toBibtex([source]), toRis([source]), toCslJson([source])]) {
      for (const value of shown(source)) expect(text, value).toContain(value);
      expect(text).not.toMatch(NOTHING);
    }
  });

  it("writes a source of which only the title is known", () => {
    const bare = sourceOf(type, 900, {});
    for (const text of [toBibtex([bare]), toRis([bare]), toCslJson([bare])]) {
      expect(text).toContain("Ogledni naslov");
      expect(text).not.toMatch(NOTHING);
    }
  });

  it("goes into the .tex with its citation and its entry", () => {
    for (const s of [source, sourceOf(type, 900, {})]) {
      const tex = texOf(docOf([s]));
      expect(tex).toContain("\\bibitem{");
      expect(tex).toContain("Ogledni naslov");
      expect(tex).not.toMatch(/\[\?\]|undefined|NaN|\[object/);
    }
  });
});

it("keeps one key per source across the .tex and the lists, also without authors and a year", () => {
  const sources = [sourceOf("patent", 900), sourceOf("standard", 901)];
  const doc = docOf(sources, sources.map((s) => ({ type: "citation", sourceId: s.id })));
  const keys = [...toBibtex(sources).matchAll(/^@\w+\{(\w+),/gm)].map((m) => m[1]);
  expect(new Set(keys).size).toBe(2);
  const tex = texOf(doc);
  for (const key of keys) expect(tex).toContain(`\\bibitem{${key}}`);
});

it("writes a citation of several sources, with its words and every entry, also inside a footnote", () => {
  const sources = [sourceOf("thesis", 900), sourceOf("legislation", 901)];
  const citation = { type: "citation", sourceId: sources[0]!.id, prefix: "usp.", locator: "3", via: "Posrednić, 1999",
    also: [{ sourceId: sources[1]!.id }] };
  for (const children of [[citation], [{ type: "footnote", id: id(5), text: "x", content: [citation] }]]) {
    const tex = texOf(docOf(sources, children));
    expect(tex.match(/\\bibitem\{/g)).toHaveLength(2);
    for (const words of ["usp.", "str. 3", "cit. prema", "[2]"]) expect(tex).toContain(words);
    expect(tex.match(/cit\. prema/g)).toHaveLength(1);
  }
});

it("packs the lists of added types next to rad.tex", async () => {
  const doc = docOf([sourceOf("software")]) as unknown as CanonicalDocumentV4;
  const built = await buildLatexPackage(doc, "Ogled", citationsFor(doc, citationStyleOf("apa")!),
    async () => ({ kind: "unavailable" }));
  expect(built.ok && built.fileName).toBe("rad.zip");
  const bytes = built.ok ? new TextDecoder().decode(await built.blob.arrayBuffer()) : "";
  for (const part of ["rad.tex", "literatura.bib", "@software{", "TY  - COMP", "\"type\": \"software\""]) expect(bytes).toContain(part);
});
