// @vitest-environment jsdom
// ED-ODABIR-KRATKI: the plus beside the caret selects the whole sentence. Every text here is invented.
import { Editor } from "@tiptap/core";
import { TextSelection } from "@tiptap/pm/state";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createEditorExtensionsV3 } from "@/editor";

import { SentencePlus } from "./SentencePlus";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const rect = () => ({ x: 0, y: 0, left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0, toJSON: () => ({}) }) as DOMRect;
for (const proto of [Range.prototype, Element.prototype] as { getClientRects: unknown; getBoundingClientRect: unknown }[]) {
  proto.getClientRects ??= () => [rect()] as unknown as DOMRectList;
  proto.getBoundingClientRect ??= rect;
}

const WORK = "00000000-0000-4000-8000-0000000000e8";
const TEXT = "Svaka priprema obroka ostavlja trag. Drugi dio slijedi.";
let editor: Editor | null = null;
let root: Root | null = null;
afterEach(() => {
  act(() => root?.unmount()); root = null; editor?.destroy(); editor = null;
  document.body.innerHTML = "";
});

async function mount(text = TEXT) {
  const place = document.createElement("div");
  document.body.append(place);
  editor = new Editor({ element: place, extensions: createEditorExtensionsV3(), content: { type: "doc", content: [{
    type: "paragraph", attrs: { nodeId: "00000000-0000-4000-8000-000000000002" },
    content: text === "" ? [] : [{ type: "text", text }] }] } });
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root?.render(createElement(SentencePlus, { editor: editor!, workId: WORK, version: 3 })); });
}

/** A click that leaves the caret at `at`. */
async function click(at: number) {
  await act(async () => {
    editor!.view.focus();
    editor!.view.dispatch(editor!.state.tr.setSelection(TextSelection.create(editor!.state.doc, at)));
    editor!.view.dom.dispatchEvent(new Event("pointerup", { bubbles: true }));
    await new Promise((r) => setTimeout(r, 10));
  });
}
const plus = () => document.querySelector<HTMLButtonElement>('button[aria-label="Komentiraj cijelu rečenicu"]');

describe("SentencePlus", () => {
  it("comes after a click into a sentence and selects that sentence", async () => {
    await mount();
    expect(plus()).toBeNull();
    await click(8);
    await vi.waitFor(() => expect(plus()).not.toBeNull());
    await act(async () => { plus()!.click(); });
    const { from, to } = editor!.state.selection;
    expect(editor!.state.doc.textBetween(from, to)).toBe("Svaka priprema obroka ostavlja trag.");
    expect(plus()).toBeNull();
  });

  it("stays away in an empty paragraph and goes away on typing", async () => {
    await mount("");
    await click(1);
    expect(plus()).toBeNull();
    act(() => root?.unmount()); root = null; editor?.destroy(); editor = null; document.body.innerHTML = "";
    await mount();
    await click(8);
    await vi.waitFor(() => expect(plus()).not.toBeNull());
    await act(async () => { editor!.view.dom.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true })); });
    expect(plus()).not.toBeNull();
    await act(async () => { editor!.view.dom.dispatchEvent(new KeyboardEvent("keydown", { key: "a", bubbles: true })); });
    expect(plus()).toBeNull();
  });
});
