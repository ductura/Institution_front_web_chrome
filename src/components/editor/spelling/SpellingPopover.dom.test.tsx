// @vitest-environment jsdom
// ED-TECNA-LJESTVICA: above 1440 px the editor is drawn with CSS zoom. The spelling menu is placed from a hidden fixed
// anchor; the clicked word's rect is screen px, so the anchor's own px must be divided by the zoom, otherwise the menu
// lands a third away from the word at 1920 px. The word and its suggestions are invented.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { commitFixWithPoint } from "../../../../packages/app/src/host/editor/fix-checkpoint/fix-checkpoint";
import type { CheckpointResult } from "../../../client/time-machine";
import type { IsolatedEdit, IsolatedEditContext } from "../isolated-edit";
import type { Editor } from "@tiptap/core";
import { history, undo, undoDepth } from "@tiptap/pm/history";
import { Schema } from "@tiptap/pm/model";
import { EditorState, TextSelection } from "@tiptap/pm/state";
import { EditorView } from "@tiptap/pm/view";

import { SpellingController } from "./controller";
import { spellingPlugin } from "./plugin";
import { SpellingPopover } from "./SpellingPopover";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let mounted: EditorView | undefined;
let root: Root | undefined;
let host: HTMLElement;
let zoom: number | undefined;
beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  zoom = undefined;
  Object.defineProperty(HTMLElement.prototype, "currentCSSZoom", { configurable: true, get: () => zoom });
});
afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  mounted?.destroy();
  mounted = undefined;
  host.remove();
  delete (HTMLElement.prototype as { currentCSSZoom?: number }).currentCSSZoom;
});

function mount(checkpoint: () => Promise<CheckpointResult> = async () => ({ kind: "saved", revision: 3 }), text = "kompostr danas") {
  const schema = new Schema({ nodes: {
    doc: { content: "paragraph+" }, paragraph: { content: "text*", toDOM: () => ["p", 0] }, text: {},
  } });
  const controller = new SpellingController({ workId: "test", storage: null });
  controller.speller = { correct: (word) => word !== "kompostr", suggest: () => ["kompost"] };
  const doc = schema.node("doc", null, [schema.node("paragraph", null, [schema.text(text)])]);
  const state = EditorState.create({ doc, plugins: [history(), spellingPlugin(controller, () => true)] });
  const view = new EditorView(host, { state });
  mounted = view;
  const editor = { view, get state() { return view.state; }, isEditable: true };
  const menu = vi.fn();
  // TextMenu listens on this same DOM node in the bubble phase, possibly before the spelling host mounts.
  view.dom.addEventListener("contextmenu", menu);
  root = createRoot(host.appendChild(document.createElement("div")));
  const save = vi.fn(checkpoint);
  const onMessage = vi.fn();
  const run = async (operation: (context: IsolatedEditContext) => Promise<boolean>) => {
    editor.isEditable = false;
    const before = { revision: 3 };
    try {
      const value = await operation({ before, editor, current: () => true,
        apply: (transaction: typeof editor.state.tr) => { view.dispatch(transaction); return true; },
      } as unknown as IsolatedEditContext);
      return { kind: value ? "confirmed" : "unchanged", before, value };
    } finally { editor.isEditable = true; }
  };
  const render = (id: string) => {
    const commitFix = commitFixWithPoint(editor as unknown as Editor, id, { run } as unknown as IsolatedEdit, save);
    act(() => root!.render(h(SpellingPopover, { editor: editor as unknown as Editor, controller, commitFix, onMessage })));
  };
  render("rad");
  return { editor, menu, save, onMessage, render, word: view.dom.querySelector<HTMLElement>("[data-spell]")! };
}

function openAt(rect: { left: number; top: number; width: number; height: number }) {
  const { word } = mount();
  word.getBoundingClientRect = () => ({ ...rect, right: rect.left + rect.width, bottom: rect.top + rect.height, x: rect.left, y: rect.top, toJSON: () => ({}) }) as DOMRect;
  act(() => { word.click(); });
  return [...host.querySelectorAll<HTMLElement>("span[aria-hidden='true']")].find((s) => s.style.height)!;
}

it("writes the anchor in the zoomed CSS px, so on screen it sits on the word", () => {
  zoom = 1.33;
  const anchor = openAt({ left: 266, top: 133, width: 66.5, height: 26.6 });
  expect(parseFloat(anchor.style.left)).toBeCloseTo(200, 5);
  expect(parseFloat(anchor.style.top)).toBeCloseTo(100, 5);
  expect(parseFloat(anchor.style.width)).toBeCloseTo(50, 5);
  expect(parseFloat(anchor.style.height)).toBeCloseTo(20, 5);
});

it("without zoom (no currentCSSZoom) the anchor takes the rect as it is", () => {
  const anchor = openAt({ left: 266, top: 133, width: 66.5, height: 26.6 });
  expect(anchor.style.left).toBe("266px");
  expect(anchor.style.top).toBe("133px");
});

function rightClick(target: Element, init: MouseEventInit = {}) {
  const event = new MouseEvent("contextmenu", { bubbles: true, cancelable: true, button: 2, clientX: 30, clientY: 40, ...init });
  act(() => { target.dispatchEvent(event); });
  return event.defaultPrevented;
}

const suggestion = () => [...document.querySelectorAll("button")].find((button) => button.textContent === "kompost");

it.each([[1, 9], [14, 4]])("keeps the text menu for a selection from %i to %i overlapping a marked word", (anchor, head) => {
  const { editor, menu, word } = mount();
  const selection = TextSelection.create(editor.state.doc, anchor, head);
  act(() => { editor.view.dispatch(editor.state.tr.setSelection(selection)); });
  expect(rightClick(word)).toBe(false);
  expect(menu).toHaveBeenCalledOnce();
  expect(suggestion()).toBeUndefined();
  expect(editor.state.selection.eq(selection)).toBe(true);
  expect(undoDepth(editor.state)).toBe(0);
});

it("opens only spelling on right-click and replaces the underlined word on request", async () => {
  const { editor, menu, word, save } = mount();
  const before = editor.state;
  expect(rightClick(word)).toBe(true);
  expect(editor.state.selection.eq(before.selection)).toBe(true);
  expect(undoDepth(editor.state)).toBe(0);
  expect(menu).not.toHaveBeenCalled();
  expect(editor.state.doc.textContent).toBe("kompostr danas");
  await act(async () => suggestion()!.click());
  expect(save).toHaveBeenCalledExactlyOnceWith("rad", "Prije ispravka", undefined, 3);
  expect(editor.state.doc.textContent).toBe("kompost danas");
  expect(undoDepth(editor.state)).toBe(1);
  expect(undo(editor.state, (tr) => {
    const restored = editor.state.apply(tr);
    expect(restored.doc.eq(before.doc)).toBe(true);
    expect(restored.selection.eq(before.selection)).toBe(true);
  })).toBe(true);
});

it("leaves Shift, keyboard, unmarked text and read-only views to their usual handlers", () => {
  const { editor, menu, word } = mount();
  expect(rightClick(word, { shiftKey: true })).toBe(false);
  expect(rightClick(word, { clientX: 0, clientY: 0 })).toBe(false);
  expect(rightClick(editor.view.dom)).toBe(false);
  const touch = new PointerEvent("contextmenu", { pointerType: "touch", button: 2, bubbles: true, cancelable: true, clientX: 30, clientY: 40 });
  act(() => { word.dispatchEvent(touch); });
  expect(touch.defaultPrevented).toBe(false);
  editor.isEditable = false;
  expect(rightClick(word)).toBe(false);
  expect(menu).toHaveBeenCalledTimes(5);
  expect(suggestion()).toBeUndefined();
});

it("does not apply a suggestion after the editor becomes read-only", () => {
  const { editor, word } = mount();
  rightClick(word);
  editor.isEditable = false;
  act(() => suggestion()!.click());
  expect(editor.state.doc.textContent).toBe("kompostr danas");
});

it("does not overwrite a word changed while suggestions were open", () => {
  const { editor, word } = mount();
  rightClick(word);
  act(() => { editor.view.dispatch(editor.state.tr.insertText("rad", 1, 9)); });
  act(() => suggestion()!.click());
  expect(editor.state.doc.textContent).toBe("rad danas");
});

it.each(["refused", "other revision", "failed"])("keeps the original and the undo history if the point is %s", async reason => {
  const { editor, word, onMessage } = mount(async () => {
    if (reason === "failed") throw Error("not available");
    return reason === "refused" ? { kind: "unavailable" } : { kind: "saved", revision: 4 };
  });
  rightClick(word);
  await act(async () => suggestion()!.click());
  expect(onMessage).toHaveBeenCalledOnce();
  expect(editor.state.doc.textContent).toBe("kompostr danas");
  expect(undoDepth(editor.state)).toBe(0);
});

it.each(["edit", "close", "other work", "other word", "double click"])("binds a delayed correction to one current word and work: %s", async change => {
  let resume!: () => void;
  const wait = new Promise<void>(done => { resume = done; });
  const original = change === "other word" ? "kompostr kompostr" : "kompostr danas";
  const { editor, word, save, render } = mount(async () => { await wait; return { kind: "alreadySaved", revision: 3 }; }, original);
  rightClick(word);
  const button = suggestion()!;
  act(() => { button.click(); button.click(); });
  expect(save).toHaveBeenCalledOnce();
  expect(editor.state.doc.textContent).toBe(original);
  if (change === "edit") act(() => editor.view.dispatch(editor.state.tr.insertText("!", 15)));
  if (change === "close") act(() => { document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });
  if (change === "other work") render("drugi");
  if (change === "other word") act(() => editor.view.dom.querySelectorAll<HTMLElement>("[data-spell]")[1]!.click());
  await act(async () => { resume(); await wait; });
  expect(editor.state.doc.textContent).toBe(change === "double click" ? "kompost danas"
    : change === "edit" ? "kompostr danas!" : original);
});

it.each(["Dodaj", "Zanemari"])("keeps %s local without requesting a checkpoint", label => {
  const { editor, word, save } = mount();
  rightClick(word);
  act(() => [...document.querySelectorAll("button")].find(button => button.textContent?.startsWith(label))!.click());
  expect(save).not.toHaveBeenCalled();
  expect(editor.state.doc.textContent).toBe("kompostr danas");
});

it("does not request a checkpoint for a stale panel even if the marked word still matches", () => {
  const { editor, word, save } = mount();
  rightClick(word);
  act(() => editor.view.dispatch(editor.state.tr.insertText("!", 15)));
  act(() => suggestion()!.click());
  expect(save).not.toHaveBeenCalled();
  expect(editor.state.doc.textContent).toBe("kompostr danas!");
});
