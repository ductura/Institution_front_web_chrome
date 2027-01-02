// F4-EDI-R19: the text of citation notes in the footnote system (INVENTAR-editor
// §8: first citation in full, then "Ibid.", then "Autor, nav. dj.", "cit. prema"
// for a secondary source). Pure: derived from the document each time, never stored.
import type { CanonicalDocumentV3, DocumentSource, FootnoteNodeV4, SourceId } from "../document/schema";
import { isCellCitation } from "../document/schema";
import { withFootnoteContent } from "./footnote-words";
import { formatBibliographyEntry, normalizePages } from "./format";
import { join, shortWorkNames } from "./short-work-names";
import type { CitationStyle } from "./style";
import type { Source } from "./types";

/** Fixed Croatian labels of the footnote style (INVENTAR-editor §8.5). */
export const FOOTNOTE_LABELS = {
  ibid: "Ibid.",
  workCited: "nav. dj.",
  citedAfter: "cit. prema",
  pages: "str.",
  unknownSource: "Izvor nije u popisu.",
} as const;

export type FootnoteNoteKind = "full" | "ibid" | "short" | "secondary" | "plain" | "orphan";

export type FootnoteNote = {
  /** 1, 2, ... in document order, over citations and plain footnotes together. */
  number: number;
  kind: FootnoteNoteKind;
  text: string;
  /** The words of each citation inside a footnote with `content`, in its order. */
  inside?: readonly string[];
};

function withPage(text: string, locator: string | undefined, style: CitationStyle): string {
  if (locator === undefined || locator === "") return text;
  // A whitespace-only locator is valid in a document; as elsewhere it is shown as stored.
  const shown = locator.trim() === "" ? locator : normalizePages(locator, style);
  return `${text}, ${FOOTNOTE_LABELS.pages} ${shown}`;
}

const viaOf = (citation: object): string | undefined =>
  "via" in citation && typeof citation.via === "string" && citation.via !== "" ? citation.via : undefined;

function ended(text: string): string {
  return text.endsWith(".") ? text : `${text}.`;
}

function withoutId(source: DocumentSource): Source {
  const rest: Partial<DocumentSource> = { ...source };
  delete rest.id;
  return rest as Source;
}

/** R-79: a cell carries no note, so its source stands there in full and in brackets, whether it was named before or not. */
export function cellSourceText(citation: { readonly locator?: string }, source: DocumentSource, style: CitationStyle): string {
  const text = formatBibliographyEntry(withoutId(source), style).replace(/\.$/, "");
  const via = viaOf(citation);
  return `(${withPage(via === undefined ? text : `${via}, ${FOOTNOTE_LABELS.citedAfter}: ${text}`, citation.locator, style)})`;
}

/**
 * The notes of a document, in order. Rules (assumptions recorded in the PR):
 * - a source cited for the first time: the full bibliography entry, then ", str. N";
 * - the same source directly after its own note: "Ibid." (with ", str. N" if it has a locator);
 * - the same source later: "Autor, nav. dj." (with page), or "Autor, Naslov, nav. dj." when the document
 *   cites another work whose author prints the same (DAN-1685);
 * - a citation with `via`: "{via}, cit. prema: …" (never "Ibid."; counts as cited);
 * - a plain footnote shows its text and breaks the "Ibid." sequence;
 * - a citation inside a footnote (`content`): in full or "nav. dj.", never "Ibid.", with no period of its own;
 * - a citation of a table cell makes no note and leaves the ones around it as they are (`cellSourceText`);
 * - a citation whose source is missing: "Izvor nije u popisu." and breaks the sequence.
 * "Ibid." always means one work: a citation is a note of its own, and one inside a footnote leaves it nothing to follow.
 * Year suffixes are not assigned here: the note shows the record as stored.
 */
export function deriveFootnoteNotes(document: CanonicalDocumentV3, style: CitationStyle): FootnoteNote[] {
  const byId = new Map<SourceId, DocumentSource>(document.sources.map((s) => [s.id, s]));
  const cited = new Map<string, Source>();
  for (const node of document.nodes) {
    if (!("children" in node)) continue;
    for (const child of withFootnoteContent(node.children)) {
      const source = child.type === "citation" ? byId.get(child.sourceId) : undefined;
      if (source !== undefined) cited.set(source.id, withoutId(source));
    }
  }
  const names = shortWorkNames(cited, style);
  const seen = new Set<SourceId>();
  const notes: FootnoteNote[] = [];
  let previous: SourceId | undefined;
  const push = (kind: FootnoteNoteKind, text: string) => notes.push({ number: notes.length + 1, kind, text });
  /** The source in full the first time, then short; with `via` after the work it is cited from. */
  const named = (doc: DocumentSource, citation: { readonly locator?: string }): string => {
    const text = seen.has(doc.id)
      ? join(names.get(doc.id)!, FOOTNOTE_LABELS.workCited)
      : formatBibliographyEntry(withoutId(doc), style).replace(/\.$/, "");
    seen.add(doc.id);
    const via = viaOf(citation);
    return withPage(via === undefined ? text : `${via}, ${FOOTNOTE_LABELS.citedAfter}: ${text}`, citation.locator, style);
  };
  for (const node of document.nodes) {
    if (!("children" in node)) continue;
    for (const child of node.children) {
      if (child.type === "footnote") {
        const inside: string[] = [];
        for (const c of (child as FootnoteNodeV4).content ?? []) {
          if (c.type !== "citation") continue;
          const doc = byId.get(c.sourceId);
          inside.push(doc === undefined ? FOOTNOTE_LABELS.unknownSource : named(doc, c));
        }
        push("plain", child.text);
        if (inside.length > 0) notes[notes.length - 1]!.inside = inside;
        previous = undefined;
      } else if (child.type === "citation" && !isCellCitation(child)) {
        const doc = byId.get(child.sourceId);
        if (doc === undefined) {
          push("orphan", FOOTNOTE_LABELS.unknownSource);
          previous = undefined;
          continue;
        }
        const via = viaOf(child);
        const wasSeen = seen.has(doc.id);
        if (via !== undefined) {
          push("secondary", ended(named(doc, child)));
          previous = undefined;
        } else if (previous === doc.id) {
          push("ibid", ended(withPage(FOOTNOTE_LABELS.ibid, child.locator, style)));
          previous = doc.id;
        } else if (wasSeen) {
          push("short", ended(named(doc, child)));
          previous = doc.id;
        } else {
          push("full", ended(named(doc, child)));
          previous = doc.id;
        }
      }
    }
  }
  return notes;
}
