// @vitest-environment jsdom
// ED-OGL-POPISI: a nested ul/ol pasted into the editor becomes list levels in
// document v5 and stays flat in v4, through the editor's own paste path. Synthetic text only.
import { Editor, type JSONContent } from "@tiptap/core";
import { afterEach, describe, expect, it } from "vitest";

import { revisionZeroDocumentV4, revisionZeroDocumentV5 } from "../document/document/revision-zero";
import { validateDocumentV4, validateDocumentV5 } from "../document/document/validate-v4";
import { V4_CORE_EXTENSIONS } from "./extensions-v4";
import { canonicalToTiptapV4, canonicalToTiptapV5, tiptapToCanonicalV4, tiptapToCanonicalV5 } from "./interop-v4";
import { createEditorExtensionsV4, createEditorExtensionsV5 } from "./schema";

const NESTED = "<ul><li>prvi</li><li>drugi<ul><li>treći<ol><li>četvrti</li><li>peti<ul><li>šesti</li></ul></li></ol></li></ul></li></ul>";

let editor: Editor | null = null;
afterEach(() => { editor?.destroy(); editor = null; });

function pasted(version: 4 | 5): unknown {
  const element = document.createElement("div");
  document.body.append(element);
  editor = new Editor({
    element, enableCoreExtensions: V4_CORE_EXTENSIONS,
    extensions: version === 5 ? createEditorExtensionsV5() : createEditorExtensionsV4(),
    content: (version === 5 ? canonicalToTiptapV5(revisionZeroDocumentV5()) : canonicalToTiptapV4(revisionZeroDocumentV4())) as JSONContent,
  });
  // jsdom has no ClipboardEvent; a plain paste event is what doPaste reads.
  editor.view.pasteHTML(NESTED, new Event("paste") as ClipboardEvent);
  const read = version === 5 ? tiptapToCanonicalV5(editor.getJSON()) : tiptapToCanonicalV4(editor.getJSON());
  expect(read.ok).toBe(true);
  return read.ok ? read.doc : null;
}

type Item = { type: string; level?: number; children?: { type: string; text?: string }[] };
const items = (doc: unknown) => (doc as { nodes: Item[] }).nodes
  .filter((node) => (node.children ?? []).some((child) => child.type === "text"))
  .map((node) => [node.type, node.level ?? 0, node.children!.map((child) => child.text ?? "").join("")]);

describe("pasted nested lists (ED-OGL-POPISI)", () => {
  it("v5: every nested list is one level deeper, at most level 2", () => {
    const doc = pasted(5);
    expect(validateDocumentV5(doc).ok).toBe(true);
    expect(items(doc)).toEqual([
      // The slice opens at the first item, so its text joins the empty paragraph at the cursor (ProseMirror, as in v4).
      ["paragraph", 0, "prvi"],
      ["bulletItem", 0, "drugi"],
      ["bulletItem", 1, "treći"],
      ["orderedItem", 2, "četvrti"],
      ["orderedItem", 2, "peti"],
      ["bulletItem", 2, "šesti"],
    ]);
    // No empty item is left behind where an outer item was split by its inner list.
    expect((doc as { nodes: Item[] }).nodes.filter((node) => /Item$/.test(node.type) && (node.children ?? []).length === 0)).toEqual([]);
  });

  it("v4: the same paste stays flat and valid", () => {
    const doc = pasted(4);
    expect(validateDocumentV4(doc).ok).toBe(true);
    expect(items(doc)).toEqual([
      // The slice opens at the first item, so its text joins the empty paragraph at the cursor (ProseMirror, as in v4).
      ["paragraph", 0, "prvi"],
      ["bulletItem", 0, "drugi"],
      ["bulletItem", 0, "treći"],
      ["orderedItem", 0, "četvrti"],
      ["orderedItem", 0, "peti"],
      ["bulletItem", 0, "šesti"],
    ]);
    expect(JSON.stringify(doc)).not.toContain("\"level\"");
  });
});
