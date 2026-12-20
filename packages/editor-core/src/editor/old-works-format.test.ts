// @vitest-environment node
import { Editor, getSchema } from "@tiptap/core";
import { TextSelection } from "@tiptap/pm/state";
import { afterEach, describe, expect, it } from "vitest";

import { validateDocumentV4 } from "../document/document";
import { FIXTURE_V4 } from "../document/document/fixture-v4";
import { revisionZeroDocumentV3 } from "../document/document/revision-zero";
import { canonicalizeJcs } from "../document/forensics/jcs";
import { V4_CORE_EXTENSIONS } from "./extensions-v4";
import { canonicalToTiptapV3, tiptapToCanonicalV3 } from "./interop-v3";
import { canonicalToTiptapV4, tiptapToCanonicalV4 } from "./interop-v4";
import { createEditorExtensionsV3, createEditorExtensionsV4, createEditorExtensionsV5 } from "./schema";

// ED-OGL-17 (b): strike, subscript, superscript and clear formatting on the
// toolbar change no old work. A v3 or v4 work opens and saves to the same
// canonical bytes, a v4 work with sup and sub stays v4, and strike exists only
// in the v5 schema. Synthetic data only.

const editors: Editor[] = [];
afterEach(() => { for (const editor of editors.splice(0)) editor.destroy(); });

function open(extensions: ReturnType<typeof createEditorExtensionsV4>, content: unknown, core?: typeof V4_CORE_EXTENSIONS) {
  const editor = new Editor({ element: null, extensions, content: content as object, ...(core ? { enableCoreExtensions: core } : {}) });
  editors.push(editor);
  return editor;
}

describe("old works and the formatting tools", () => {
  it("a v4 work with sup and sub opens and saves to the same canonical bytes and stays v4", () => {
    const editor = open(createEditorExtensionsV4(), canonicalToTiptapV4(FIXTURE_V4), V4_CORE_EXTENSIONS);
    const saved = tiptapToCanonicalV4(editor.getJSON());
    expect(saved.ok).toBe(true);
    if (!saved.ok) return;
    expect(saved.doc.schemaVersion).toBe(4);
    expect(canonicalizeJcs(saved.doc)).toBe(canonicalizeJcs(FIXTURE_V4));
  });

  it("a v3 work opens and saves to the same canonical bytes", () => {
    const zero = revisionZeroDocumentV3();
    const editor = open(createEditorExtensionsV3(), canonicalToTiptapV3(zero));
    const saved = tiptapToCanonicalV3(editor.getJSON());
    expect(saved.ok).toBe(true);
    if (!saved.ok) return;
    expect(canonicalizeJcs(saved.doc)).toBe(canonicalizeJcs(zero));
  });

  it("strike is a mark of the v5 schema only; sup and sub are in v4 and v5", () => {
    const v3 = getSchema(createEditorExtensionsV3()).marks;
    const v4 = getSchema(createEditorExtensionsV4()).marks;
    const v5 = getSchema(createEditorExtensionsV5()).marks;
    expect([v3.strike, v4.strike]).toEqual([undefined, undefined]);
    expect(v5.strike).toBeDefined();
    expect([!!v4.sup, !!v4.sub, !!v5.sup, !!v5.sub]).toEqual([true, true, true, true]);
  });

  it("superscript then subscript on a v4 work leaves a valid v4 document with sub only", () => {
    const editor = open(createEditorExtensionsV4(), canonicalToTiptapV4(FIXTURE_V4), V4_CORE_EXTENSIONS);
    let from = 0;
    editor.state.doc.descendants((node, pos) => { if (!from && node.isText && node.text === "Prvi ") from = pos; });
    editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, from, from + 4)));
    editor.chain().toggleMark("sup").run();
    editor.chain().unsetMark("sup").toggleMark("sub").run();
    const saved = tiptapToCanonicalV4(editor.getJSON());
    expect(saved.ok).toBe(true);
    if (!saved.ok) return;
    expect(validateDocumentV4(saved.doc).ok).toBe(true);
    expect(saved.doc.schemaVersion).toBe(4);
    const marks = JSON.stringify(saved.doc).match(/"text":"Prvi","marks":\[[^\]]*\]/)?.[0];
    expect(marks).toBe('"text":"Prvi","marks":["bold","sub"]');
  });
});
