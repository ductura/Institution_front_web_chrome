/**
 * ED-CIJELI (C-63, prototype acad.js fnNote): the list of notes of the footnote system, "1. Autor, Naslov, str. 3.",
 * "2. Ibid.", "3. Autor, nav. dj.". Display only: derived from the document by deriveFootnoteNotes each time, never stored.
 * When the document cannot be projected (a state the canonical schema rejects) the list is "unavailable", not empty.
 */
import { deriveFootnoteNotes, type FootnoteNote } from "../../../../../../editor-core/src/document/citation/index.ts";
import type { CitationStyle } from "../../../../../../editor-core/src/document/citation/index.ts";
import { tiptapToCanonicalV3 } from "../../../../../../editor-core/src/editor/interop-v3.ts";
import { tiptapToCanonicalV4 } from "../../../../../../editor-core/src/editor/interop-v4.ts";

export type FootnoteList = { readonly kind: "notes"; readonly notes: readonly FootnoteNote[] } | { readonly kind: "unavailable" };

export function footnoteList(json: unknown, style: CitationStyle): FootnoteList {
  if (json === null || json === undefined) return { kind: "unavailable" };
  try {
    const candidate = tiptapToCanonicalV3(json);
    if (candidate.ok) return { kind: "notes", notes: deriveFootnoteNotes(candidate.doc, style) };
    // A v4 work holds blocks that v3 does not know (table, image, formula ...): project it as v4. Notes read only
    // `sources` and the inline children of each block, which v4 keeps unchanged.
    const v4 = tiptapToCanonicalV4(json);
    if (!v4.ok) return { kind: "unavailable" };
    return { kind: "notes", notes: deriveFootnoteNotes(v4.doc as unknown as Parameters<typeof deriveFootnoteNotes>[0], style) };
  } catch {
    return { kind: "unavailable" };
  }
}
