/**
 * ED-CIJELI (C-63, prototype acad.js fnNote): the list of notes of the footnote system, "1. Autor, Naslov, str. 3.",
 * "2. Ibid.", "3. Autor, nav. dj.". Display only: derived from the document by deriveFootnoteNotes each time, never stored.
 * When the document cannot be projected (a state the canonical schema rejects) the list is "unavailable", not empty.
 */
import { deriveFootnoteNotes, type FootnoteNote } from "../../../../../../editor-core/src/document/citation/index.ts";
import type { CitationStyle } from "../../../../../../editor-core/src/document/citation/index.ts";
import { tiptapToCanonicalV3 } from "../../../../../../editor-core/src/editor/interop-v3.ts";

export type FootnoteList = { readonly kind: "notes"; readonly notes: readonly FootnoteNote[] } | { readonly kind: "unavailable" };

export function footnoteList(json: unknown, style: CitationStyle): FootnoteList {
  if (json === null || json === undefined) return { kind: "unavailable" };
  try {
    const candidate = tiptapToCanonicalV3(json);
    if (!candidate.ok) return { kind: "unavailable" };
    return { kind: "notes", notes: deriveFootnoteNotes(candidate.doc, style) };
  } catch {
    return { kind: "unavailable" };
  }
}
