// The submitted document as editor content: the schema version picks the same extension set the student editor uses
// for that work, and the canonical document is projected with the same interop. Null when the document cannot be
// parsed as any known version (the caller then falls back to the plain renderer in submitted-text.ts).
import type { Extensions } from "@tiptap/core";

import { validateDocumentV4, validateDocumentV5, validateVersionedDocument } from "@/domain/document";
import { canonicalToTiptap } from "../../../../../editor-core/src/editor/interop";
import { canonicalToTiptapV2 } from "../../../../../editor-core/src/editor/interop-v2";
import { canonicalToTiptapV3 } from "../../../../../editor-core/src/editor/interop-v3";
import { withoutIndexTerms } from "../../../../../editor-core/src/editor/index-terms";
import { canonicalToTiptapV4 } from "../../../../../editor-core/src/editor/interop-v4";
import { ChapterNumbers } from "../../../../../editor-core/src/editor/chapter-numbers";
import {
  createEditorExtensions, createEditorExtensionsV2, createEditorExtensionsV3, createEditorExtensionsV4, createEditorExtensionsV5,
} from "../../../../../editor-core/src/editor/schema";
import { CaptionNumbers } from "../../editor/toc/caption-numbers";

// The prototype's locked sheet keeps its heading numbers (#ed h2::before, editor.css:111), so ChapterNumbers (display only,
// decorations, never text) is part of the read-only set.
// Numbers of headings, tables and pictures: display only, never text of the work.
const READING = [ChapterNumbers, CaptionNumbers];

export type SubmittedEditorContent = { readonly content: unknown; readonly extensions: Extensions };

export function submittedEditorContent(raw: unknown): SubmittedEditorContent | null {
  try {
    // ED-OGL-POPISI: a v5 text opens in the v5 schema, so its list levels, alignment and strike show as written.
    const v5 = validateDocumentV5(raw);
    if (v5.ok) return { content: canonicalToTiptapV4(withoutIndexTerms(v5.doc)), extensions: [...createEditorExtensionsV5(""), ...READING] };
    const v4 = validateDocumentV4(raw);
    if (v4.ok) return { content: canonicalToTiptapV4(v4.doc), extensions: [...createEditorExtensionsV4(""), ...READING] };
    const previous = validateVersionedDocument(raw);
    if (!previous.ok) return null;
    const doc = previous.doc;
    if (doc.schemaVersion === 3) return { content: canonicalToTiptapV3(doc), extensions: [...createEditorExtensionsV3(""), ...READING] };
    if (doc.schemaVersion === 2) return { content: canonicalToTiptapV2(doc), extensions: [...createEditorExtensionsV2(""), ...READING] };
    return { content: canonicalToTiptap(doc), extensions: [...createEditorExtensions(""), ...READING] };
  } catch {
    return null;
  }
}
