/**
 * ED-CIJELI (C-63, prototype acad.js fnNote): the list of notes of the footnote system, "1. Autor, Naslov, str. 3.",
 * "2. Ibid.", "3. Autor, nav. dj.". Display only: derived from the document by deriveFootnoteNotes each time, never stored.
 * When the document cannot be projected (a state the canonical schema rejects) the list is "unavailable", not empty.
 */
import { citingBlocks, deriveFootnoteNotes, type FootnoteNote } from "../../../../../../editor-core/src/document/citation/index.ts";
import type { CitationStyle } from "../../../../../../editor-core/src/document/citation/index.ts";
import { basicDocumentV5 } from "../../sources-mention/basic-references-v5";
import { tiptapToCanonicalV3 } from "../../../../../../editor-core/src/editor/interop-v3.ts";
import { tiptapToCanonicalV4, tiptapToCanonicalV5 } from "../../../../../../editor-core/src/editor/interop-v4.ts";

export type FootnoteList = { readonly kind: "notes"; readonly notes: readonly FootnoteNote[] } | { readonly kind: "unavailable" };

export function footnoteList(json: unknown, style: CitationStyle): FootnoteList {
  if (json === null || json === undefined) return { kind: "unavailable" };
  try {
    const candidate = tiptapToCanonicalV3(json);
    if (candidate.ok) return { kind: "notes", notes: deriveFootnoteNotes(candidate.doc, style) };
    // A v4 work holds blocks that v3 does not know (table, image, formula ...): project it as v4. Notes read only
    // `sources` and the inline children of each block, which v4 keeps unchanged. A box ("Okvir") holds paragraphs,
    // so its paragraphs are read in its place (Codex review of 1724e833): the numbers in the text count them too.
    // A source named in a table cell makes no note, but two works are told apart by it as well (R-79).
    // ED-OGL-POPISI: a v5 work (list levels, strike, align) projects as v5; the notes read the same fields.
    const v4 = ((read) => read.ok ? read : tiptapToCanonicalV5(json))(tiptapToCanonicalV4(json));
    if (!v4.ok) return { kind: "unavailable" };
    if (v4.doc.schemaVersion === 5) {
      const basic = basicDocumentV5(v4.doc, true);
      if (basic) return { kind: "notes", notes: basic.footnotes.map((text, i) => ({ number: i + 1, kind: "plain", text })) };
    }
    const doc = { ...v4.doc, nodes: citingBlocks(v4.doc.nodes) };
    return { kind: "notes", notes: deriveFootnoteNotes(doc as unknown as Parameters<typeof deriveFootnoteNotes>[0], style) };
  } catch {
    return { kind: "unavailable" };
  }
}
