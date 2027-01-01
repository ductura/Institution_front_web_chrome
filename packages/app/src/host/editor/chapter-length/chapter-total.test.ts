import { describe, expect, it } from "vitest";

import {
  DOCUMENT_SCHEMA_VERSION_V3,
  documentWordCount,
  textNode,
  type CanonicalDocumentV3,
  type DocumentNodeV3,
  type NodeId,
} from "../../../../../editor-core/src/document/document/index.ts";

import { chapterWordCounts } from "./chapter-length";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}` as NodeId;
const heading = (n: number, level: 1 | 2 | 3, text: string) => ({ type: "heading" as const, id: id(n), level, children: [textNode(text)] });
const paragraph = (n: number, text: string) => ({ type: "paragraph" as const, id: id(n), children: [textNode(text)] });
const documentOf = (...nodes: DocumentNodeV3[]): CanonicalDocumentV3 => ({ schemaVersion: DOCUMENT_SCHEMA_VERSION_V3, sources: [], nodes });
const sum = (doc: CanonicalDocumentV3) => [...chapterWordCounts(doc).values()].reduce((a, b) => a + b, 0);

describe("E03: words by chapter against the whole text", () => {
  const preamble = paragraph(1, "Ogledni tekst prije prvog poglavlja.");
  const headings = [heading(2, 1, "Uvod"), heading(4, 2, "Uža tema"), heading(6, 3, "Primjer u nizu"), heading(8, 1, "Zaključak")];
  const bodies = [paragraph(3, "jedan dva tri"), paragraph(5, "četiri pet"), paragraph(7, "šest"), paragraph(9, "sedam osam devet deset")];
  const whole = documentOf(preamble, ...headings.flatMap((h, i) => [h, bodies[i]!]));

  it("adds up to the text under the headings, counting nested chapters once", () => {
    expect(chapterWordCounts(whole).size).toBe(4);
    expect(sum(whole)).toBe(documentWordCount(documentOf(...bodies)));
  });

  it("differs from the total only by the headings and the text before the first one", () => {
    expect(documentWordCount(whole) - sum(whole)).toBe(documentWordCount(documentOf(preamble, ...headings)));
  });
});
