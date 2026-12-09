// ED-PREDAJE-PRIKAZ: what the teacher's read-only view shows for a citation, a footnote and the list of literature
// of a submitted document. Pure: derived from the submitted document each time, nothing is stored or sent. The
// contract names no citation style for the teacher's read (TODO(ugovor)), so the default style (FPZG) is used.
import {
  deriveBibliography, formatCitation, type Bibliography,
} from "../../../../../../editor-core/src/document/citation/index.ts";
import type {
  CanonicalDocumentV2, CanonicalDocumentV4, DocumentNodeV4, InlineNodeV4,
} from "../../../../../../editor-core/src/document/document/schema.ts";
import { citationStyleOf, DEFAULT_STYLE_ID } from "../../../editor/citation-styles/catalog";
import { v4ViewMessages as text } from "./messages.hr";

export type References = {
  /** The in-text form of each citation atom (identity of the node in the document). */
  readonly citations: ReadonlyMap<InlineNodeV4, string>;
  /** The number of each footnote atom, in document order. */
  readonly footnoteNumbers: ReadonlyMap<InlineNodeV4, number>;
  readonly footnotes: readonly string[];
  /** Entries of the list of literature, each in the style's order. */
  readonly literature: readonly string[];
};

export const NO_REFERENCES: References = { citations: new Map(), footnoteNumbers: new Map(), footnotes: [], literature: [] };

type Inlines = { readonly children: readonly InlineNodeV4[] };
const hasChildren = (node: unknown): node is Inlines => Array.isArray((node as Inlines).children);

/** Every block that holds inline atoms, in document order, a box's paragraphs included. */
function inlineBlocks(nodes: readonly DocumentNodeV4[]): Inlines[] {
  return nodes.flatMap((node): Inlines[] => {
    if (node.type === "box") return inlineBlocks(node.children);
    return node.type !== "table" && node.type !== "image" && hasChildren(node) ? [node] : [];
  });
}

/**
 * The citations, footnotes and literature of a v4 document. A citation of a source the document does not list is
 * shown as `citationOrphan`; a source cited more than once is listed once.
 */
export function referencesOf(document: CanonicalDocumentV4): References {
  const style = citationStyleOf(DEFAULT_STYLE_ID);
  const blocks = inlineBlocks(document.nodes);
  const atoms = blocks.flatMap((block) => block.children);
  if (style === null || !atoms.some((a) => a.type === "citation" || a.type === "footnote")) return NO_REFERENCES;
  // deriveBibliography reads only `nodes[].children` and `sources`: the blocks that hold atoms are enough.
  const bibliography: Bibliography = deriveBibliography(
    { schemaVersion: 2, nodes: blocks, sources: document.sources } as unknown as CanonicalDocumentV2, style);
  const citations = new Map<InlineNodeV4, string>();
  const footnoteNumbers = new Map<InlineNodeV4, number>();
  const footnotes: string[] = [];
  for (const atom of atoms) {
    if (atom.type === "citation") citations.set(atom, formatCitation(atom, bibliography, style) ?? text.citationOrphan);
    else if (atom.type === "footnote") {
      footnotes.push(atom.text);
      footnoteNumbers.set(atom, footnotes.length);
    }
  }
  return { citations, footnoteNumbers, footnotes, literature: bibliography.entries.map((entry) => entry.text) };
}
