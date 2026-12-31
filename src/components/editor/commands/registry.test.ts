// @vitest-environment jsdom
// NAR-8: the command lists of the palette and the right-click menu, pinned as they were before the registry. Invented text.
import { Editor } from "@tiptap/core";
import { describe, expect, it } from "vitest";

import { createEditorExtensionsV3 } from "@/editor";

import { textMenuEntries, type MenuContext } from "../../../../packages/app/src/host/editor/toolbar/context-menu-model";
import { paletteActions } from "./palette";

const base: MenuContext = { role: "student", editable: true, hasSelection: true, canComment: true };
const rows = (c: MenuContext) => (textMenuEntries(c) ?? []).map((e) =>
  e.kind === "item" ? [e.id, e.label, e.hint ?? "", e.disabled ? "off" : ""].join("|") : `${e.kind}|${"label" in e ? e.label : ""}`);

function paletteRows(select: boolean, editable = true) {
  const editor = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV3(), editable, content: {
    type: "doc", content: [{ type: "paragraph", attrs: { nodeId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb3" }, content: [{ type: "text", text: "Ogledni tekst o rijekama." }] }] } });
  if (select) editor.commands.setTextSelection({ from: 3, to: 12 });
  const list = paletteActions(editor as never, () => {}).map((a) => [a.id, a.label, a.hint ?? "", a.disabled ? "off" : ""].join("|"));
  editor.destroy();
  return list;
}

describe("the command lists (NAR-8)", () => {
  it("the right-click menu offers the same entries, names and keys", () => {
    expect({
      selection: rows(base),
      inQuoteWithoutFootnote: rows({ ...base, inQuote: true, footnote: false }),
      caret: rows({ ...base, hasSelection: false }),
      teacher: rows({ ...base, role: "teacher" }),
      collaborator: rows({ ...base, role: "collaborator" }),
    }).toMatchSnapshot();
  });

  it("the palette offers the same entries, names and keys", () => {
    expect({ selection: paletteRows(true), caret: paletteRows(false), readOnly: paletteRows(false, false) }).toMatchSnapshot();
  });
});
