// ED-PREDAJE-PRIKAZ: what the teacher's read-only view shows for a citation, a footnote and the list of literature
// of a submitted document. Pure: derived from the submitted document each time, nothing is stored or sent. The
// style is the caller's (work-style.ts reads the one kept at the submission); without it the default (FPZG) is used.
import { basicReferencesV5 } from "../../../editor/sources-mention/basic-references-v5";
import {
  deriveBibliography, deriveFootnoteNotes, footnoteWords, formatCitation, withFootnoteContent, type Bibliography, type CitationStyle,
} from "../../../../../../editor-core/src/document/citation/index.ts";
import type {
  CanonicalDocumentV2, CanonicalDocumentV3, CanonicalDocumentV4, CanonicalDocumentV5, CitationNodeV3, DocumentNodeV4, FootnoteNodeV4, InlineNodeV4,
} from "../../../../../../editor-core/src/document/document/schema.ts";
import { deriveChapters } from "../../../../../../editor-core/src/document/document/chapters.ts";
import { DEFAULT_REFERENCE_STYLE, type ReferenceStyle } from "../work-style";
import { blockCitations, MISSING_SOURCE, withVia } from "../../../editor/sources-mention/citation-text";

export type References = {
  readonly basic?: boolean;
  /** The in-text form of each citation atom (identity of the node in the document). */
  readonly citations: ReadonlyMap<InlineNodeV4, string>;
  /** The number of each footnote atom, in document order; in the footnote system also of each citation. */
  readonly footnoteNumbers: ReadonlyMap<InlineNodeV4, number>;
  readonly chapterNumbers: ReadonlyMap<string, string>;
  /** The words of each note, the citations inside it included. */
  readonly footnotes: readonly string[];
  /** The notes that hold formatted text or citations, by their place in `footnotes`. */
  readonly formatted: ReadonlyMap<number, FootnoteNodeV4>;
  /** Entries of the list of literature, each in the style's order. */
  readonly literature: readonly string[];
};

export const NO_REFERENCES: References = { citations: new Map(), footnoteNumbers: new Map(), chapterNumbers: new Map(), footnotes: [], formatted: new Map(), literature: [] };

type Inlines = { readonly children: readonly InlineNodeV4[] };
const hasChildren = (node: unknown): node is Inlines => Array.isArray((node as Inlines).children);

/** Every block that holds inline atoms, in document order, a box's paragraphs included. */
function inlineBlocks(nodes: readonly DocumentNodeV4[]): Inlines[] {
  return nodes.flatMap((node): Inlines[] => {
    if (node.type === "box") return inlineBlocks(node.children);
    return node.type !== "table" && node.type !== "image" && hasChildren(node) ? [node] : [];
  });
}

/** The text of every citation of one block, as the student's sheet shows it. */
export function citationTexts<T extends { readonly type: string }>(
  children: readonly T[], bibliography: Bibliography, style: CitationStyle,
): Map<T, string> {
  type Citation = T & CitationNodeV3;
  const texts = blockCitations(children, (node): node is Citation => node.type === "citation", (node) => {
    const line = formatCitation(node, bibliography, style);
    return line === undefined ? null : withVia(line, node.via);
  });
  return new Map([...texts].map(([node, text]) => [node, text ?? MISSING_SOURCE]));
}

/**
 * The citations, footnotes and literature of a v3 or v4 document. A citation of a source the document does not list is
 * marked as missing; a source cited more than once is listed once. In the footnote system citations and
 * footnotes share one numbering and the notes hold the text of both, as in the student's editor.
 */
export function referencesOf(
  document: CanonicalDocumentV3 | CanonicalDocumentV4 | CanonicalDocumentV5,
  { style, footnotes: asNotes }: ReferenceStyle = DEFAULT_REFERENCE_STYLE,
): References {
  const blocks = inlineBlocks(document.nodes);
  const atoms = blocks.flatMap((block) => block.children);
  const chapterNumbers = new Map<string, string>();
  if (atoms.some((atom) => atom.type === "crossReference")) {
    // Only the heading levels and ids determine chapter numbering.
    const headings = document.nodes.flatMap((node) => node.type === "heading"
      ? [{ type: node.type, id: node.id, level: node.level, children: [] }] : []);
    for (const chapter of deriveChapters({ schemaVersion: 1, nodes: headings }).chapters) {
      chapterNumbers.set(chapter.blockId, chapter.number);
    }
  }
  if (!atoms.some((a) => a.type === "citation" || a.type === "footnote")) {
    return { ...NO_REFERENCES, chapterNumbers };
  }
  if (document.schemaVersion === 5) {
    const basic = basicReferencesV5(atoms, document.sources, chapterNumbers, asNotes);
    if (basic) return basic;
  }
  // deriveBibliography reads only `nodes[].children` and `sources`: the blocks that hold atoms are enough.
  const bibliography: Bibliography = deriveBibliography(
    { schemaVersion: 2, nodes: blocks.map(({ children }) => ({ children: withFootnoteContent(children) })), sources: document.sources } as unknown as CanonicalDocumentV2, style);
  const literature = bibliography.entries.map((entry) => entry.text);
  const citations = new Map<InlineNodeV4, string>();
  const footnoteNumbers = new Map<InlineNodeV4, number>();
  const formatted = new Map<number, FootnoteNodeV4>();
  const wordsOf = (note: FootnoteNodeV4, place: number, named?: readonly string[]): string => {
    if (!note.content) return note.text;
    // A citation inside a note stays text of that note; the footnote system names its source as its own notes do.
    const lines = named === undefined ? citationTexts(note.content, bibliography, style)
      : new Map(note.content.filter((node) => node.type === "citation").map((node, i) => [node, named[i] ?? MISSING_SOURCE]));
    lines.forEach((line, atom) => citations.set(atom, line));
    formatted.set(place, note);
    return footnoteWords(note, (cited) => lines.get(cited) ?? MISSING_SOURCE);
  };
  if (asNotes) {
    const notes = deriveFootnoteNotes({ nodes: blocks, sources: document.sources } as unknown as CanonicalDocumentV3, style);
    const texts = notes.map((note) => note.text);
    atoms.filter((atom) => atom.type === "citation" || atom.type === "footnote").forEach((atom, i) => {
      footnoteNumbers.set(atom, i + 1);
      if (atom.type === "footnote") texts[i] = wordsOf(atom, i, notes[i]!.inside ?? []);
    });
    return { citations, footnoteNumbers, chapterNumbers, footnotes: texts, formatted, literature };
  }
  for (const { children } of blocks) citationTexts(children, bibliography, style).forEach((line, atom) => citations.set(atom, line));
  const footnotes: string[] = [];
  for (const atom of atoms) {
    if (atom.type === "footnote") {
      footnotes.push(wordsOf(atom, footnotes.length));
      footnoteNumbers.set(atom, footnotes.length);
    }
  }
  return { citations, footnoteNumbers, chapterNumbers, footnotes, formatted, literature };
}
