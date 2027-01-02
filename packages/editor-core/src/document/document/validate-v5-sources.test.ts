import { describe, expect, it } from "vitest";

import {
  ADDED_SOURCE_TYPES,
  SOURCE_TYPES,
  SOURCE_TYPES_V5,
} from "./schema";
import { missingSourceFields } from "./validate-sources";
import { validateVersionedDocument } from "./validate";
import { validateDocumentV4, validateDocumentV5 } from "./validate-v4";

// The source types only v5 has (contract v5 §2.12.1). Synthetic data only.
const S = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const P = "11111111-1111-4111-8111-111111111111";
const person = { kind: "person", family: "Autor", given: "Ana" };
const withSource = (source: object, schemaVersion = 5) => ({
  schemaVersion,
  sources: [{ id: S, title: "Naslov", ...source }],
  nodes: [{ type: "paragraph", id: P, children: [] }],
});
const errorsOf = (value: unknown, validate: typeof validateDocumentV5 | typeof validateVersionedDocument | typeof validateDocumentV4 = validateDocumentV5) => {
  const outcome = validate(value);
  return outcome.ok ? [] : outcome.errors.map((error) => [error.path, error.code]);
};
const accepts = (value: unknown) => expect(validateDocumentV5(value)).toEqual({ ok: true, doc: value });

/** What a source of the type lacks when it has only its title; the contract, written out. */
const ASKED: Record<(typeof ADDED_SOURCE_TYPES)[number], string[]> = {
  thesis: ["authors", "year", "institution"],
  legislation: ["gazette"],
  caseLaw: ["court", "caseNumber", "decisionDate"],
  archival: [],
  standard: ["standardNumber"],
  patent: [],
  dataset: [],
  software: [],
  interview: [],
  artwork: [],
  audiovisual: [],
};

describe("the source types only v5 has (§2.12.1)", () => {
  it("adds eleven types to the four of v2, which stay as they are", () => {
    expect(SOURCE_TYPES).toEqual(["book", "article", "chapter", "web"]);
    expect(SOURCE_TYPES_V5).toEqual([...SOURCE_TYPES, ...ADDED_SOURCE_TYPES]);
    expect(ADDED_SOURCE_TYPES).toHaveLength(11);
  });

  it.each(ADDED_SOURCE_TYPES)("%s: only the title is required, and v2 to v4 refuse it", (type) => {
    const bare = { id: S, type, title: "Naslov" };
    accepts(withSource(bare));
    expect(missingSourceFields(bare)).toEqual(ASKED[type]);
    accepts(
      withSource({
        type,
        authors: [person],
        year: 2020,
        pages: "1-9",
        accessed: "2026-01-02",
        doi: "10.1234/a",
        isbn: "080442957X",
        edition: "2.",
        series: "Niz",
        translator: [person],
        url: "https://primjer.invalid/a",
      }),
    );
    for (const [version, validate] of [[2, validateVersionedDocument], [3, validateVersionedDocument], [4, validateDocumentV4]] as const) {
      const old = withSource({ type, authors: [person], year: 2020 }, version);
      expect(errorsOf(old, validate)).toEqual([["$.sources[0].type", "SOURCE_TYPE_INVALID"]]);
    }
    expect(errorsOf(withSource({ type, url: "ftp://primjer.invalid/a" }))).toEqual([
      ["$.sources[0].url", "SOURCE_URL_INVALID"],
    ]);
  });

  it.each<[string, string, number]>([
    ["thesis", "institution", 300],
    ["legislation", "gazette", 300],
    ["legislation", "gazetteIssue", 100],
    ["caseLaw", "court", 300],
    ["caseLaw", "caseNumber", 100],
    ["archival", "archive", 300],
    ["archival", "collection", 300],
    ["archival", "signature", 100],
    ["standard", "standardNumber", 100],
    ["patent", "patentNumber", 100],
    ["patent", "office", 300],
    ["dataset", "repository", 300],
    ["dataset", "version", 100],
    ["software", "version", 100],
    ["artwork", "medium", 200],
    ["artwork", "holder", 300],
    ["audiovisual", "medium", 200],
    ["audiovisual", "duration", 100],
  ])("%s.%s: text up to %i code points, of no other type", (type, field, max) => {
    accepts(withSource({ type, [field]: "\u{1F600}".repeat(max) }));
    for (const value of ["a".repeat(max + 1), "", " a", 1, null]) {
      expect(errorsOf(withSource({ type, [field]: value }))).toEqual([
        [`$.sources[0].${field}`, "SOURCE_FIELD_INVALID"],
      ]);
    }
    expect(errorsOf(withSource({ type: "book", [field]: "a" }))).toEqual([[`$.sources[0].${field}`, "UNKNOWN_FIELD"]]);
  });

  it.each<[string, string, readonly unknown[], readonly unknown[], string]>([
    ["thesis", "thesisKind", ["undergraduate", "graduate", "specialist", "doctoral"], ["Graduate", "", null, 1], "SOURCE_FIELD_INVALID"],
    ["legislation", "celex", ["32016R0679", "12012E/TXT", "02016R0679-20160504", "62014CJ0362"], ["2016/679", "32016r0679", "", null], "SOURCE_FIELD_INVALID"],
    ["legislation", "eli", ["/eli/primjer/2020/1", "https://primjer.invalid/eli/2020/1"], ["eli/2020/1", "/eli/", "https://primjer.invalid/2020", "/eli/a b", "", null], "SOURCE_FIELD_INVALID"],
    ["caseLaw", "ecli", ["ECLI:HR:PRIM:2020:1", "ECLI:EU:C:2020:1.A"], ["HR:PRIM:2020:1", "ecli:hr:prim:2020:1", "ECLI:HR:PRIM:20:1", "", null], "SOURCE_FIELD_INVALID"],
    ["caseLaw", "decisionDate", ["2024-02-29"], ["2023-02-29", "2024-2-9", "", null], "SOURCE_DATE_INVALID"],
    ["interview", "interviewDate", ["2024-02-29"], ["29. 2. 2024.", null], "SOURCE_DATE_INVALID"],
    ["interview", "interviewer", [[person], Array.from({ length: 20 }, () => person)], [[], Array.from({ length: 21 }, () => person), "Ana", null], "SOURCE_INTERVIEWER_INVALID"],
  ])("%s.%s has a form of its own", (type, field, good, wrong, code) => {
    for (const value of good) accepts(withSource({ type, [field]: value }));
    for (const value of wrong) {
      expect(errorsOf(withSource({ type, [field]: value })), String(value)).toEqual([[`$.sources[0].${field}`, code]]);
    }
  });
});
