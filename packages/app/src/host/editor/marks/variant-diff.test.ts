// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { afterEach, describe, expect, it } from "vitest";

import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { createEditorExtensionsV4 } from "../../../../../editor-core/src/editor/schema";
import { variantDiffs } from "./variant-diff";

const GROUP = "dddddddd-0000-4000-8000-dddddddddddd";
let editor: Editor | null = null;
afterEach(() => { editor?.destroy(); editor = null; });

function sheet(...blocks: [string, string | null][]) {
  editor = new Editor({
    element: document.createElement("div"), enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: createEditorExtensionsV4(),
    content: { type: "doc", content: blocks.map(([text, variantGroup]) => ({ type: "paragraph", attrs: { variantGroup }, content: [{ type: "text", text }] })) },
  });
  const doc = editor.state.doc;
  return variantDiffs(doc, { added: "a", missing: "m" }).find()
    .map((d) => [doc.textBetween(d.from, d.to), (d as unknown as { type: { attrs: { class: string } } }).type.attrs.class]);
}

describe("R-111: differences between a paragraph and its variant", () => {
  it("marks the new words in the variant and the left-out ones in the main paragraph", () => {
    expect(sheet(["Suša traje dugo.", GROUP], ["Suša traje kratko.", GROUP])).toEqual([["dugo", "m"], ["kratko", "a"]]);
  });

  it("marks nothing for equal versions or for paragraphs without a variant", () => {
    expect(sheet(["Isto.", GROUP], ["Isto.", GROUP])).toEqual([]);
    editor?.destroy();
    expect(sheet(["Jedan.", null], ["Drugi.", null])).toEqual([]);
  });
});
