import { describe, expect, it } from "vitest";

import { CITATION_PURPOSES, type CanonicalDocumentV5 } from "../../../../../editor-core/src/document/document/schema.ts";
import { basicDocumentV5 } from "./basic-references-v5";

// Sample data only.
const SOURCE = { id: "00000000-0000-4000-8000-000000000900", type: "book", authors: [{ kind: "person", family: "Probić", given: "Ana" }],
  year: 2020, title: "Ogledna knjiga", place: "Zagreb", publisher: "Naklada Proba" };
const docOf = (purpose: string) => ({ schemaVersion: 5, sources: [SOURCE], nodes: [
  { type: "paragraph", id: "00000000-0000-4000-8000-000000000001", children: [{ type: "citation", sourceId: SOURCE.id, purpose }] },
] }) as unknown as CanonicalDocumentV5;

describe("a citation with a purpose", () => {
  it.each(CITATION_PURPOSES)("keeps the faculty's style (%s)", (purpose) => {
    expect(basicDocumentV5(docOf(purpose), false)).toBeNull();
  });
});
