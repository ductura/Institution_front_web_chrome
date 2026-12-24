// @vitest-environment jsdom
// ED-POB-126: a started cross-reference takes its target from a click on the sheet.
import { Editor } from "@tiptap/core";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { FIXTURE_V4 } from "../../../../packages/editor-core/src/document/document/fixture-v4";
import { canonicalToTiptapV4 } from "../../../../packages/editor-core/src/editor/interop-v4";
import { createEditorExtensionsV4 } from "../../../../packages/editor-core/src/editor/schema";
import { crossReferenceMessages as t } from "./messages.hr";
import { PickTargetOnSheet } from "./PickTargetOnSheet";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const tableId = FIXTURE_V4.nodes.find(({ type }) => type === "table")!.id;
const calls = { onPick: vi.fn((_: string) => true), onClose: vi.fn(), onAbandon: vi.fn() };
let editor: Editor;
let root: Root;
beforeEach(() => {
  const sheet = document.createElement("div");
  const host = document.createElement("div");
  document.body.append(sheet, host);
  editor = new Editor({ element: sheet, extensions: createEditorExtensionsV4(), content: canonicalToTiptapV4(FIXTURE_V4) });
  root = createRoot(host);
  act(() => root.render(<PickTargetOnSheet editor={editor} {...calls} />));
});
afterEach(() => {
  act(() => root.unmount());
  editor.destroy();
  document.body.innerHTML = "";
  vi.clearAllMocks();
});

const press = (target: Element, type = "click") => {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true });
  act(() => { target.dispatchEvent(event); });
  return event;
};
const status = () => document.querySelector('[role="status"]')?.textContent;

it("announces what to do and holds the focus on the way out", () => {
  expect(status()).toContain(t.pickStatus);
  expect(document.activeElement?.textContent).toBe(t.pickCancel);
  press(document.activeElement!);
  expect(calls.onClose).toHaveBeenCalledOnce();
});

it("takes the table from a click in its cell and leaves the caret alone", () => {
  const cell = editor.view.dom.querySelector("td, th")!;
  const before = editor.state.selection;
  expect(press(cell, "mousedown").defaultPrevented).toBe(true);
  press(cell);
  expect(calls.onPick).toHaveBeenCalledExactlyOnceWith(tableId);
  expect(editor.state.selection.eq(before)).toBe(true);
});

it("says so when the click hits no target, and goes on waiting", () => {
  press(editor.view.dom.querySelector("p")!);
  expect(calls.onPick).not.toHaveBeenCalled();
  expect(status()).toContain(t.pickMiss);
  // The second miss is a new message, so a screen reader says it again; the way out keeps the focus.
  const said = document.querySelector('[role="status"] p');
  press(editor.view.dom.querySelector("p")!);
  expect(status()).toContain(t.pickMiss);
  expect(document.querySelector('[role="status"] p')).not.toBe(said);
  expect(document.activeElement?.textContent).toBe(t.pickCancel);
});

it("says that the reference could not be inserted", () => {
  calls.onPick.mockReturnValueOnce(false);
  press(editor.view.dom.querySelector("td, th")!);
  expect(status()).toContain(t.insertUnavailable);
});

it("gives up when the student uses another control or the work changes", () => {
  const other = document.createElement("button");
  document.body.append(other);
  press(other, "pointerdown");
  expect(calls.onAbandon).toHaveBeenCalledOnce();
  // Enter or Space on a control sends a click with no pointer before it.
  press(other);
  expect(calls.onAbandon).toHaveBeenCalledTimes(2);
  act(() => { editor.commands.insertContentAt(1, "a"); });
  expect(calls.onAbandon).toHaveBeenCalledTimes(3);
});

it("gives the sheet back when it ends", () => {
  expect(editor.view.dom.style.cursor).toBe("crosshair");
  act(() => root.render(null));
  expect(editor.view.dom.style.cursor).toBe("");
  press(editor.view.dom.querySelector("td, th")!);
  expect(calls.onPick).not.toHaveBeenCalled();
});
