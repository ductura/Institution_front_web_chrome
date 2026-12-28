// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createEditorExtensionsV3 } from "@/editor";
import { MAX_STASH, parseStash, storageKey } from "./left-model";
import { leftHr as t } from "./messages.hr";

let editor: Editor;
let root: Root;
vi.mock("../../../../../../src/components/editor/LocalDocument.tsx", async original => ({
  ...await original<object>(), useLocalEditor: () => editor,
}));
const { Stash } = await import("./LeftSectionsHost");
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const key = storageKey("stash", "w");
function open() {
  editor = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV3(),
    content: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Prva druga" }] }] } });
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root.render(h(Stash, { workId: "w" })));
  editor.commands.setTextSelection({ from: 5, to: 11 });
}
const click = () => act(() => document.querySelector("button")!.click());
afterEach(() => {
  vi.restoreAllMocks();
  act(() => root.unmount());
  editor.destroy();
  document.body.replaceChildren();
  localStorage.clear();
});

describe("stashing from the left panel", () => {
  it.each(["full", "quota"])("keeps the selection and all snippets on %s", reason => {
    open();
    const before = editor.state;
    const saved = JSON.stringify(Array.from({ length: reason === "full" ? MAX_STASH : 1 },
      (_, i) => ({ id: String(i), text: "Isječak " + i, at: "t" })));
    localStorage.setItem(key, saved);
    if (reason === "quota") vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("quota"); });
    click();
    expect(editor.state.doc.eq(before.doc)).toBe(true);
    expect(editor.state.selection.eq(before.selection)).toBe(true);
    expect(localStorage.getItem(key)).toBe(saved);
    expect(document.body.textContent).toContain(reason === "full" ? t.stash.full : t.stash.notKept);
  });

  it("keeps a selection that includes a footnote in the work", () => {
    open();
    editor.commands.insertContentAt(6, { type: "footnote", attrs: { text: "Bilješka" } });
    editor.commands.setTextSelection({ from: 5, to: 12 });
    const before = editor.state;
    click();
    expect(editor.state.doc.eq(before.doc)).toBe(true);
    expect(editor.state.selection.eq(before.selection)).toBe(true);
    expect(localStorage.getItem(key)).toBeNull();
    expect(document.body.textContent).toContain(t.stash.embedded);
  });

  it("uses the current selection and updates the list after saving", () => {
    open();
    click();
    expect(editor.state.doc.textContent).toBe("Prva");
    expect(parseStash(JSON.parse(localStorage.getItem(key)!))[0]?.text).toBe(" druga");
    expect(document.body.textContent).toContain(t.stash.restore);
  });

  it("puts a piece back with the button, and shows it on the list again after the undo", () => {
    open();
    click();
    const restore = () => [...document.querySelectorAll("button")].find(({ textContent }) => textContent === t.stash.restore);
    act(() => restore()!.click());
    expect(editor.state.doc.textContent).toBe("Prva druga");
    expect(restore()).toBeUndefined();
    act(() => { editor.commands.undo(); });
    expect(editor.state.doc.textContent).toBe("Prva");
    expect(restore()).toBeDefined();
    act(() => { editor.commands.redo(); });
    expect(editor.state.doc.textContent).toBe("Prva druga");
    expect(restore()).toBeUndefined();
  });
});
