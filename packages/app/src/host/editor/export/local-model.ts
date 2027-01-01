// LM-E1-WEB: what the local .docx and the local print page read from a work in the same way: heading numbers,
// cross reference texts, list numbers, footnote and citation order. Pure; no browser and no server.
import { deriveChapters } from "../../../../../editor-core/src/document/document/chapters.ts";
import { APPENDIX_LABEL, captionNumbers, chaptersWithAppendices, type CaptionNumber } from "../../../../../editor-core/src/editor/appendix-numbers";
import type {
  CanonicalDocumentV4Plus, DocumentNodeV4, DocumentSource, InlineNodeV4, VersionedDocument,
} from "../../../../../editor-core/src/document/document/index.ts";
import { basicDocumentV5 } from "../sources-mention/basic-references-v5";
import { missingSourceFields } from "../../../../../editor-core/src/document/document/validate-sources.ts";
import { bulletMarker, itemMarker, orderedListNumbers } from "../../../../../editor-core/src/lists/numbering";
import { LIST_LEVELS, MAX_LIST_START, SOURCE_TYPES } from "../../../../../editor-core/src/document/document/schema.ts";
import { withFootnoteContent } from "../../../../../editor-core/src/document/citation/footnote-words.ts";
import { blockCitations, withVia } from "../sources-mention/citation-text";
import type { TexCitations } from "../stem/latex";
import { localExportText as t } from "./messages.hr";

/** Any accepted canonical document: v1 to v3 are a subset of the v4 node shapes. */
export type ExportDocument = CanonicalDocumentV4Plus | VersionedDocument;

export type Labels = {
  /** Heading numbers by block id, as the editor draws them. */
  readonly headings: ReadonlyMap<string, string>;
  /** The number of a table, image, formula, code block or box, by block id. */
  readonly numbers: ReadonlyMap<string, number | string>;
  /** How each table, picture, listing and formula is counted, for the fields of Word. */
  readonly captions: ReadonlyMap<string, CaptionNumber>;
  /** The text a cross reference to a block shows. */
  readonly references: ReadonlyMap<string, string>;
};

export const nodesOf = (doc: ExportDocument): readonly DocumentNodeV4[] => doc.nodes as readonly DocumentNodeV4[];
export const sourcesOf = (doc: ExportDocument): readonly DocumentSource[] => ("sources" in doc ? doc.sources : [])
  .filter((source): source is DocumentSource =>
    (SOURCE_TYPES as readonly string[]).includes(source.type) && missingSourceFields(source).length === 0);

const plainTitle = (title: string): string => title.trim().replace(/\s+/gu, " ").toLocaleLowerCase("hr");

/** The work ends with its own chapter for the literature, so the list goes under it without another title (DAN-1680). */
export function endsWithLiterature(doc: ExportDocument): boolean {
  const last = nodesOf(doc).findLast((node) => node.type === "heading");
  if (last === undefined) return false;
  const title = plainTitle(last.children.map((child) => (child.type === "text" ? child.text : (child as { type: string }).type === "hardBreak" ? " " : "")).join(""));
  return t.bibliographyTitles.some((own) => plainTitle(own) === title);
}

export function labelsOf(doc: ExportDocument): Labels {
  const headings = new Map<string, string>();
  const numbers = new Map<string, number | string>();
  const captions = new Map<string, CaptionNumber>();
  const count = captionNumbers();
  const references = new Map<string, string>();
  for (const chapter of chaptersWithAppendices(doc as VersionedDocument)) {
    headings.set(chapter.blockId, chapter.number);
    // "Prilog A" says what it is on its own.
    references.set(chapter.blockId, chapter.number.startsWith(APPENDIX_LABEL) ? chapter.number : `${t.chapter} ${chapter.number}`);
  }
  const counts = new Map<string, number>();
  const prefixes = { table: t.table, image: t.figure, codeBlock: t.listing, formula: "" } as const;
  for (const node of nodesOf(doc)) {
    const caption = count(node);
    const key = node.type === "box" ? node.kind : node.type in prefixes ? node.type : null;
    if (key === null || key === "proof") continue;
    const number = caption?.value ?? (counts.get(key) ?? 0) + 1;
    if (caption) captions.set(node.id, caption);
    else counts.set(key, number as number);
    numbers.set(node.id, number);
    const prefix = node.type === "box" ? t.boxes[node.kind as keyof typeof t.boxes] : prefixes[node.type as keyof typeof prefixes];
    references.set(node.id, node.type === "formula" ? `(${number})` : `${prefix} ${number}`);
  }
  return { headings, numbers, captions, references };
}

export type ListPlace = { readonly ordered: boolean; readonly level: number; readonly number: number;
  readonly marker?: string; readonly format?: string; readonly text?: string; readonly restart?: boolean } | null;

/** Each block's place in a list, numbered as `orderedListNumbers` of editor-core numbers it. */
export function listPlaces(doc: ExportDocument): ListPlace[] {
  const counters = LIST_LEVELS.map(() => 0);
  const nodes = nodesOf(doc);
  const labels = orderedListNumbers(nodes, { levels: doc.schemaVersion === 5 });
  return nodes.map((node, i) => {
    if (node.type !== "orderedItem" && node.type !== "bulletItem") {
      counters.fill(0);
      return null;
    }
    const level = doc.schemaVersion === 5 ? (node.level ?? 0) : 0;
    counters.fill(0, level + 1);
    const start = node.type === "orderedItem" && doc.schemaVersion === 5 ? node.start : undefined;
    counters[level] = node.type === "orderedItem" ? (start ?? (doc.schemaVersion === 5 ? counters[level]! % MAX_LIST_START : counters[level]!) + 1) : 0;
    const place = { ordered: node.type === "orderedItem", level, number: counters[level]!, ...(start && { restart: true }) };
    if (doc.schemaVersion !== 5) return place;
    // A checkbox or the student's own sign (v5 §2.19, §2.20) goes before the style.
    const own = node.type === "bulletItem" && (node.marker || typeof node.checked === "boolean") ? itemMarker(node) : undefined;
    if (own) return { ...place, marker: own, format: "bullet", text: own };
    if (!node.listStyle) {
      // Preserve the historical level label: Word would number the 28th
      // item "bb)" instead of "ab)". Only explicit styles use Word's counter.
      return place.ordered && level % 3 === 1 && place.number > 26
        ? { ...place, marker: labels[i]!, format: "lowerLetter", text: labels[i]! } : place;
    }
    if (node.type === "bulletItem") {
      const marker = bulletMarker(node.listStyle)!;
      return { ...place, marker, format: "bullet", text: marker };
    }
    const format = {
      decimalDot: "decimal", decimalParen: "decimal", lowerLetterParen: "lowerLetter",
      upperLetterDot: "upperLetter", lowerRomanDot: "lowerRoman", upperRomanDot: "upperRoman",
      lowerRomanParens: "lowerRoman", decimalMultilevel: "decimal",
    }[node.listStyle];
    const counter = `%${level + 1}`;
    // 1.1 is written out: each level here is its own Word list, which cannot read the numbers above it.
    const text = node.listStyle === "decimalMultilevel" ? labels[i]!
      : node.listStyle === "lowerRomanParens" ? `(${counter})` : `${counter}${node.listStyle.endsWith("Paren") ? ")" : "."}`;
    return { ...place, marker: labels[i]!, format, text };
  });
}

/** Citations in the order of the text, and which sources the work cites. */
export function citer(doc: ExportDocument, citations: TexCitations) {
  const basic = doc.schemaVersion === 5 && basicDocumentV5(doc, false);
  const sources = new Map(sourcesOf(doc).map((s) => [s.id as string, s]));
  const cited = new Set<string>();
  return {
    /** The citations of one block as the sheet shows them; null for a source the work does not list. */
    inBlock(children: readonly InlineNodeV4[]): ReadonlyMap<InlineNodeV4, string | null> {
      if (basic) return new Map(children.flatMap(child =>
        child.type === "citation" ? [[child, basic.citations.get(child) ?? null] as const] : []));
      // A numeric style numbers a source when it is first asked for, so the ones inside a footnote are asked for in their place.
      const inOrder = withFootnoteContent(children);
      if (inOrder !== children) for (const c of inOrder) {
        const source = c.type === "citation" ? sources.get(c.sourceId) : undefined;
        if (source !== undefined) citations.inText(source);
      }
      return blockCitations(children, (c): c is Extract<InlineNodeV4, { type: "citation" }> => c.type === "citation", (citation) => {
        const { sourceId, locator } = citation;
        const source = sources.get(sourceId);
        if (source === undefined) return null;
        cited.add(sourceId);
        return withVia(citations.inText(source, locator), "via" in citation ? citation.via : undefined);
      });
    },
    /** The list of literature, only what was cited, in the style's order. */
    entries(): string[] {
      if (basic) return basic.literature;
      return citations.order(sourcesOf(doc).filter((s) => cited.has(s.id))).map((s) => citations.entry(s));
    },
  };
}

export const xmlSafe = (s: string): string =>
  // Characters XML 1.0 cannot hold become U+FFFD: visible, never silently dropped.
  s.replace(/[^\t\n\r\u{20}-\u{D7FF}\u{E000}-\u{FFFD}\u{10000}-\u{10FFFF}]/gu, "\uFFFD")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export const SAFE_LINK = /^(?:https?:\/\/|mailto:)/i;
