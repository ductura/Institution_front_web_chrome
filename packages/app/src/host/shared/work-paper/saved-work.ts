// A saved version's canonical document, of any schema version, as the editor's JSON and as the blocks of the sheet.
import { replayBlocks, replaySources } from "@/components/replay/replay-view";
import { validateDocumentV4, validateDocumentV5, validateVersionedDocument, type DocumentNodeV3 } from "@/domain/document";

import { canonicalToTiptap } from "../../../../../editor-core/src/editor/interop";
import { canonicalToTiptapV2 } from "../../../../../editor-core/src/editor/interop-v2";
import { canonicalToTiptapV3 } from "../../../../../editor-core/src/editor/interop-v3";
import { withoutIndexTerms } from "../../../../../editor-core/src/editor/index-terms";
import { canonicalToTiptapV4 } from "../../../../../editor-core/src/editor/interop-v4";

/** Null when it is a document of no version known here; throws when it is not JSON. */
export function savedJson(document: string) {
  const raw: unknown = JSON.parse(document);
  const v5 = validateDocumentV5(raw);
  if (v5.ok) return canonicalToTiptapV4(withoutIndexTerms(v5.doc));
  const v4 = validateDocumentV4(raw);
  if (v4.ok) return canonicalToTiptapV4(v4.doc);
  const older = validateVersionedDocument(raw);
  if (!older.ok) return null;
  return older.doc.schemaVersion === 3 ? canonicalToTiptapV3(older.doc)
    : older.doc.schemaVersion === 2 ? canonicalToTiptapV2(older.doc) : canonicalToTiptap(older.doc);
}

export type WorkBlocks = { readonly nodes: readonly DocumentNodeV3[]; readonly sources: readonly unknown[] };

/** The blocks and sources of the editor's JSON (`editor.getJSON()`), for `WorkPaper`; null when they cannot be read. */
export function workBlocks(json: unknown): WorkBlocks | null {
  const nodes = replayBlocks(json);
  return nodes === null ? null : { nodes, sources: replaySources(json) };
}

/** The same of a saved version. */
export function savedWork(document: string): WorkBlocks | null {
  try {
    return workBlocks(savedJson(document));
  } catch {
    return null;
  }
}
