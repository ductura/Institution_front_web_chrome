// @vitest-environment jsdom
// ED-POB-70: the two-page view is read-only: entering and leaving it moves neither the cursor nor unsaved text. Invented text.
import { Editor } from "@tiptap/core";
import { undoDepth } from "@tiptap/pm/history";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { createEditorExtensionsV4 } from "@/editor";
import { pagedHr } from "./messages.hr";
import { pageSlices, TwoPages } from "./TwoPages";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
afterEach(() => { document.body.replaceChildren(); });

describe("pageSlices", () => {
  it("cuts the sheet at the bands between two pages", () => {
    expect(pageSlices(2300, [{ top: 1100, bottom: 1124 }])).toEqual([{ top: 0, height: 1100 }, { top: 1124, height: 1176 }]);
    expect(pageSlices(900, [])).toEqual([{ top: 0, height: 900 }]);
  });
});

it("keeps the cursor and the unsaved text on entering and leaving", () => {
  const article = document.createElement("article");
  document.body.append(article);
  const editor = new Editor({ element: article, extensions: createEditorExtensionsV4(),
    content: { type: "doc", content: [{ type: "paragraph", attrs: { nodeId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2" }, content: [{ type: "text", text: "Ogledni tekst." }] }] } });
  editor.commands.insertContentAt(7, "novi ");
  editor.commands.setTextSelection(9);
  const before = editor.state;
  const steps = undoDepth(before);
  const drawn = editor.view.dom.innerHTML;

  const at = document.createElement("div");
  document.body.append(at);
  const root = createRoot(at);
  let open = true;
  act(() => root.render(createElement(TwoPages, { editor, onClose: () => { open = false; } })));
  const view = article.parentElement!.querySelector("dialog")!;
  expect(view.getAttribute("aria-label")).toBe(pagedHr.twoPages);
  act(() => { [...view.querySelectorAll("button")].find((b) => b.textContent === pagedHr.twoPagesBack)!.click(); });
  act(() => root.unmount());

  expect(open).toBe(false);
  expect(editor.state.doc).toBe(before.doc);
  expect(editor.state.selection.from).toBe(9);
  expect(editor.view.dom.innerHTML).toBe(drawn);
  expect(undoDepth(editor.state)).toBe(steps);
  expect(editor.getText()).toBe("Oglednnovi i tekst.");
  editor.destroy();
});
