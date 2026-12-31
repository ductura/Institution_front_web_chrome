import { describe, expect, it } from "vitest";

import { SOURCE_TYPES_V5, type DocumentSourceV5, type SourceTypeV5, type CanonicalDocumentV5 } from "../../../../../editor-core/src/document/document/schema.ts";
import { validateDocumentV5 } from "../../../../../editor-core/src/document/document/validate-v4.ts";
import { addedTypeNames } from "../bibliography/added-type-names.hr";
import { buildElements } from "../../teacher/text-elements/model";
import { studioSources } from "../../teacher/n06/studio-sources";
import { literatureOf } from "../bibliography/teacher/literature-model";
import { missingFields, typeName } from "../bibliography/student/bibliography-model";
import { citationStyleOf, DEFAULT_STYLE_ID } from "../citation-styles/catalog";
import { basicDocumentV5 } from "../sources-mention/basic-references-v5";
import { texCitationsOf } from "../stem/latex-export-menu";
import { citer, sourcesOf } from "./local-model";

// Every name, title and source here is sample data. A type the schema gains has no sample below, so this file
// stops building and the loop fails until every print of a source knows the new type.
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const author = { kind: "person", family: "Probić", given: "Ana" } as const;
const full = { authors: [author], year: 2020 };

/** For each type, the fields it may carry; each value must show up in the list of literature. */
const SAMPLES: Record<SourceTypeV5, Partial<DocumentSourceV5>> = {
  book: { ...full, place: "Zagreb", publisher: "Naklada Proba" },
  article: { ...full, journal: "Ogledni časopis", volume: "4" },
  chapter: { ...full, bookTitle: "Ogledni zbornik", editors: [author], place: "Split", publisher: "Naklada Proba" },
  web: { ...full, url: "https://example.org/a", accessed: "2021-02-03" },
  thesis: { ...full, institution: "Ogledni fakultet", thesisKind: "graduate", place: "Rijeka" },
  legislation: { gazette: "Ogledno glasilo", gazetteIssue: "7/2020", celex: "32020R0001", eli: "https://example.org/eli/ogled/1" },
  caseLaw: { court: "Ogledni sud", caseNumber: "P-1/2020", decisionDate: "2020-05-06", ecli: "ECLI:HR:OGS:2020:1" },
  archival: { archive: "Ogledni arhiv", collection: "Ogledna zbirka", signature: "OA-12" },
  standard: { standardNumber: "OGN 123", publisher: "Ogledni zavod" },
  patent: { patentNumber: "OG1234", office: "Ogledni ured" },
  dataset: { repository: "Ogledni repozitorij", version: "2.1" },
  software: { publisher: "Naklada Proba", version: "3.0" },
  interview: { interviewer: [{ kind: "person", family: "Ispitić", given: "Iva" }], interviewDate: "2020-07-08" },
  artwork: { medium: "ulje na platnu", holder: "Ogledni muzej" },
  audiovisual: { medium: "film", publisher: "Ogledni studio", duration: "01:30:00" },
};

const sourceOf = (type: SourceTypeV5, fields: Partial<DocumentSourceV5>) =>
  ({ id: id(900), type, title: "Ogledni naslov", ...fields }) as DocumentSourceV5;
const docOf = (source: DocumentSourceV5) => ({ schemaVersion: 5, sources: [source], nodes: [
  { type: "paragraph", id: id(1), children: [{ type: "citation", sourceId: source.id }] },
] }) as unknown as CanonicalDocumentV5;

/** Every value a source stores, as the list shows it: names by family name, the kind of a thesis by its name. */
const shown = (fields: Partial<DocumentSourceV5>) => Object.entries(fields).flatMap(([key, value]) =>
  key === "thesisKind" ? ["Diplomski rad"] : Array.isArray(value) ? value.map((a) => (a as { family: string }).family) : [String(value)]);

const PLAIN = ["book", "article", "chapter", "web"];
const NOTHING = /undefined|null|NaN|\[object/;

describe.each(SOURCE_TYPES_V5)("source type %s is printed everywhere", (type) => {
  for (const [kind, fields] of [["only a title", {}], ["all its fields", SAMPLES[type]]] as const) {
    const source = sourceOf(type, fields);
    const doc = docOf(source);

    it(`${kind}: the local export and the teacher's views`, () => {
      expect(validateDocumentV5(doc)).toEqual(expect.objectContaining({ ok: true }));
      const sheet = citer(doc, texCitationsOf(citationStyleOf(DEFAULT_STYLE_ID)!, doc.sources));
      const paragraph = doc.nodes[0] as unknown as { children: never[] };
      const cited = [...sheet.inBlock(paragraph.children).values()];
      expect(cited).toHaveLength(1);
      const entries = sheet.entries();
      expect(entries).toHaveLength(1);
      const elements = buildElements(doc as never);
      const printed = JSON.stringify([cited, entries, elements, literatureOf(doc), studioSources(doc)]);
      expect(printed).toContain("Ogledni naslov");
      expect(printed).not.toMatch(NOTHING);
      if (!PLAIN.includes(type)) expect(typeName(type)).toBe(addedTypeNames[type as keyof typeof addedTypeNames]);
    });
  }

  it("shows every stored field of the type", () => {
    const basic = basicDocumentV5(docOf(sourceOf(type, SAMPLES[type])), false);
    if (PLAIN.includes(type)) return;  // The faculty's style prints a complete source of v4.
    for (const value of shown(SAMPLES[type])) expect(basic?.literature[0], value).toContain(value);
  });

  it("never hands an added type to the style engine, which does not know it", () => {
    const doc = docOf(sourceOf(type, SAMPLES[type]));
    expect(sourcesOf(doc)).toHaveLength(PLAIN.includes(type) ? 1 : 0);
    expect(basicDocumentV5(doc, false) === null).toBe(PLAIN.includes(type));
  });
});

describe("what an added type lacks", () => {
  it("asks only for what the contract names", () => {
    expect(missingFields({ type: "software", title: "Ogledni program" })).toEqual([]);
    expect(missingFields({ type: "caseLaw", title: "Ogledna odluka" })).toEqual(["sud", "broj predmeta", "datum odluke"]);
  });
});
