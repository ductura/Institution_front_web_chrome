// @vitest-environment jsdom
// ED-POB-131: "Unesi u kazalo…" from the text menu marks every occurrence. Every text here is invented.
import { Editor } from "@tiptap/core";
import { TextSelection } from "@tiptap/pm/state";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it } from "vitest";

import { createEditorExtensionsV5 } from "@/editor";

import { indexEntries } from "../../../../../editor-core/src/editor/index-terms";
import { TextMenu } from "./TextMenu";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const rect = () => ({ x: 0, y: 0, left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0, toJSON: () => ({}) }) as DOMRect;
for (const proto of [Range.prototype, Element.prototype] as { getClientRects: unknown; getBoundingClientRect: unknown }[]) {
  proto.getClientRects ??= () => [rect()] as unknown as DOMRectList;
  proto.getBoundingClientRect ??= rect;
}
// jsdom has no modal dialogs.
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };

let editor: Editor | null = null;
let root: Root | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; editor?.destroy(); editor = null; document.body.innerHTML = ""; });

it("opens the dialog from the menu and enters the word everywhere", async () => {
  const place = document.createElement("div");
  const host = document.createElement("div");
  document.body.append(place, host);
  editor = new Editor({ element: place, extensions: createEditorExtensionsV5(), content: { type: "doc", content: [{ type: "paragraph", attrs: { nodeId: "00000000-0000-4000-8000-000000000001" }, content: [{ type: "text", text: "Vrt i vrt." }] }] } });
  root = createRoot(host);
  await act(async () => { root?.render(createElement(TextMenu, { editor: editor!, workId: "", version: 5 })); });
  editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, 1, 4)));
  await act(async () => { editor!.view.dom.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 0, clientY: 0 })); });
  const entry = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((b) => b.textContent?.includes("Unesi u kazalo"));
  await act(async () => { entry!.click(); });
  expect(document.querySelector<HTMLInputElement>("dialog input")!.value).toBe("Vrt");
  const add = [...document.querySelectorAll<HTMLButtonElement>("dialog button")].find((b) => b.textContent === "Unesi");
  await act(async () => { add!.click(); });
  expect(indexEntries(editor.state.doc)[0]).toMatchObject({ term: "Vrt", positions: [1, 7] });
  expect(document.querySelector("dialog")).toBeNull();
});
