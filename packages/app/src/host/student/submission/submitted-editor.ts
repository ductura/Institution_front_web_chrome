// The submitted document as editor content: the schema version picks the same extension set the student editor uses
// for that work, and the canonical document is projected with the same interop. Null when the document cannot be
// parsed as any known version (the caller then falls back to the plain renderer in submitted-text.ts).
import type { Extensions } from "@tiptap/core";

import { validateDocumentV4, validateVersionedDocument } from "@/domain/document";
import { canonicalToTiptap } from "../../../../../editor-core/src/editor/interop";
import { canonicalToTiptapV2 } from "../../../../../editor-core/src/editor/interop-v2";
import { canonicalToTiptapV3 } from "../../../../../editor-core/src/editor/interop-v3";
import { canonicalToTiptapV4 } from "../../../../../editor-core/src/editor/interop-v4";
import {
  createEditorExtensions, createEditorExtensionsV2, createEditorExtensionsV3, createEditorExtensionsV4,
} from "../../../../../editor-core/src/editor/schema";

export type SubmittedEditorContent = { readonly content: unknown; readonly extensions: Extensions };

export function submittedEditorContent(raw: unknown): SubmittedEditorContent | null {
  try {
    const v4 = validateDocumentV4(raw);
    if (v4.ok) return { content: canonicalToTiptapV4(v4.doc), extensions: createEditorExtensionsV4("") };
    const previous = validateVersionedDocument(raw);
    if (!previous.ok) return null;
    const doc = previous.doc;
    if (doc.schemaVersion === 3) return { content: canonicalToTiptapV3(doc), extensions: createEditorExtensionsV3("") };
    if (doc.schemaVersion === 2) return { content: canonicalToTiptapV2(doc), extensions: createEditorExtensionsV2("") };
    return { content: canonicalToTiptap(doc), extensions: createEditorExtensions("") };
  } catch {
    return null;
  }
}
