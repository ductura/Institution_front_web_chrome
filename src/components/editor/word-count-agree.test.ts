import { describe, expect, it } from "vitest";

import { documentWordCount } from "../../../packages/editor-core/src/document/document/word-count";
import type { VersionedDocument } from "../../../packages/editor-core/src/document/document/schema";
import { countTextWords as selectionWords } from "../../lib/i18n/length-line";
import { CITATION_MARK, wordCount as reviewWords } from "./review/words";

// ED-STATUS-ISPOD: the status bar (journal count), the review (pregled, session, digest) and a selection must say
// the same number for the same text; the 52 / 53 words of one text came from two different rules.

type Piece = string | { atom: true };

/** The text as the journal holds it: an atom is a child without characters. */
const documentOf = (blocks: readonly (readonly Piece[])[]): VersionedDocument => ({
  schemaVersion: 3,
  sources: [],
  nodes: blocks.map((children) => ({
    type: "paragraph",
    children: children.map((child) => (typeof child === "string" ? { type: "text", text: child, marks: [] } : { type: "citation", attrs: {} })),
  })),
}) as unknown as VersionedDocument;

/** The text as the review model holds it: an atom is one visible mark. */
const reviewText = (children: readonly Piece[]) => children.map((c) => (typeof c === "string" ? c : CITATION_MARK)).join("");
/** The text as a selection reads it (textBetween with " " for a leaf). */
const selectionText = (children: readonly Piece[]) => children.map((c) => (typeof c === "string" ? c : " ")).join("");

const CASES: readonly [name: string, blocks: readonly (readonly Piece[])[], words: number][] = [
  ["plain words", [["jedan dva tri"]], 3],
  ["punctuation stays on its word", [["Dobar dan, svijete! Kako ste?"]], 5],
  ["a dash on its own is one word", [["prvo – drugo"]], 3],
  ["a hyphenated word is one word", [["društveno-ekonomski odnosi"]], 2],
  ["a number with separators is one word", [["iznos 1.234,56 kn"]], 3],
  ["an abbreviation with dots is one word", [["tj. u.a. itd."]], 3],
  ["quotes and brackets", [["„navod“ (vidi dalje) [1]"]], 4],
  ["a citation separates and is no word", [["Prva", { atom: true }, "riječ"]], 2],
  ["a citation after a space", [["Prva ", { atom: true }, " riječ"]], 2],
  ["a citation alone", [[{ atom: true }]], 0],
  ["two citations in a row", [["a", { atom: true }, { atom: true }, "b c"]], 3],
  ["extra whitespace and tabs", [["  jedan \t dva  "]], 2],
  ["empty", [[""]], 0],
];

describe("one word count for one text", () => {
  it.each(CASES)("%s", (_name, blocks, words) => {
    expect(documentWordCount(documentOf(blocks))).toBe(words);
    expect(blocks.reduce((sum, block) => sum + reviewWords(reviewText(block)), 0)).toBe(words);
    expect(blocks.reduce((sum, block) => sum + selectionWords(selectionText(block)), 0)).toBe(words);
  });

  it("agrees on a whole work of several blocks", () => {
    const blocks: Piece[][] = [["Uvod u rad"], ["Prva rečenica – s crticom i dobro-poznatim pojmom.", { atom: true }, " Druga 12.5 rečenica."], [""], ["Kraj."]];
    const journal = documentWordCount(documentOf(blocks));
    expect(blocks.reduce((sum, block) => sum + reviewWords(reviewText(block)), 0)).toBe(journal);
    expect(blocks.reduce((sum, block) => sum + selectionWords(selectionText(block)), 0)).toBe(journal);
    expect(journal).toBe(3 + 8 + 3 + 0 + 1);
  });
});
