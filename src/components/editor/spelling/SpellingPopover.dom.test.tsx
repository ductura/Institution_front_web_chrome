// @vitest-environment jsdom
// ED-TECNA-LJESTVICA: above 1440 px the editor is drawn with CSS zoom. The spelling menu is placed from a hidden fixed
// anchor; the clicked word's rect is screen px, so the anchor's own px must be divided by the zoom, otherwise the menu
// lands a third away from the word at 1920 px. The word and its suggestions are invented.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import type { Editor } from "@tiptap/core";
import { Schema } from "@tiptap/pm/model";
import { EditorState } from "@tiptap/pm/state";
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

function mount() {
  const schema = new Schema({ nodes: {
    doc: { content: "paragraph+" }, paragraph: { content: "text*", toDOM: () => ["p", 0] }, text: {},
  } });
  const controller = new SpellingController({ workId: "test", storage: null });
  controller.speller = { correct: (word) => word !== "kompostr", suggest: () => ["kompost"] };
  const doc = schema.node("doc", null, [schema.node("paragraph", null, [schema.text("kompostr danas")])]);
  const state = EditorState.create({ doc, plugins: [spellingPlugin(controller, () => true)] });
  const view = new EditorView(host, { state });
  mounted = view;
  const editor = { view, get state() { return view.state; }, isEditable: true };
  const menu = vi.fn();
  // TextMenu listens on this same DOM node in the bubble phase, possibly before the spelling host mounts.
  view.dom.addEventListener("contextmenu", menu);
  root = createRoot(host.appendChild(document.createElement("div")));
  act(() => root!.render(h(SpellingPopover, { editor: editor as unknown as Editor, controller })));
  return { editor, menu, word: view.dom.querySelector<HTMLElement>("[data-spell]")! };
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

it("opens only spelling on right-click and replaces the underlined word on request", () => {
  const { editor, menu, word } = mount();
  expect(rightClick(word)).toBe(true);
  expect(menu).not.toHaveBeenCalled();
  expect(editor.state.doc.textContent).toBe("kompostr danas");
  act(() => suggestion()!.click());
  expect(editor.state.doc.textContent).toBe("kompost danas");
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
