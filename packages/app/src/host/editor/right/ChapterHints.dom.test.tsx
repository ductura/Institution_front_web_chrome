// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { createEditorExtensionsV3 } from "../../../../../editor-core/src/editor/schema";
import { HELP_CHANGED, settingsKey } from "../../../../../../src/components/editor/help/preferences";
import * as hints from "../hints/hints-model";
import { ChapterHints } from "./ChapterHints";
import { chapterHintsHr as t } from "./chapter-hints-model";
import { jumpToBlock } from "./jump";

vi.mock("./jump", () => ({ jumpToBlock: vi.fn() }));

let editor: Editor;
let host: HTMLElement;
let root: Root;
const button = () => host.querySelector<HTMLButtonElement>("li button")!;
const type = (text: string) => {
  for (const letter of text) act(() => { editor.commands.insertContent(letter); });
};
const settle = () => act(() => { vi.advanceTimersByTime(500); });

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const block = (text: string, type = "paragraph") => ({ type, content: [{ type: "text", text }] });
  editor = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV3(),
    content: { type: "doc", content: [block("Vidi XYZ u tekstu."), block("Drugo", "heading"), block("U literaturi se navodi primjer.") ] } });
  host = document.createElement("div");
  root = createRoot(host);
  act(() => root.render(<ChapterHints editor={editor} scope="s" workId="w" />));
});
afterEach(() => {
  act(() => root.unmount());
  editor.destroy();
  localStorage.clear();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("coalesces text reads without redrawing the same labels or losing their new positions", () => {
  const draw = vi.spyOn(t, "all");
  const scan = vi.spyOn(hints, "findHints");
  const first = button();
  const prefix = "Primjer unosa ";
  type(prefix);
  settle();
  expect(scan).toHaveBeenCalledTimes(1);
  expect(draw).not.toHaveBeenCalled();
  expect(button()).toBe(first);
  act(() => first.click());
  expect(jumpToBlock).toHaveBeenCalledWith(editor, prefix.length + 6);
  act(() => { editor.commands.setTextSelection(editor.state.doc.content.size - 1); });
  expect(button().textContent).toBe("Tvrdnja traži izvor");
  expect(scan).toHaveBeenCalledTimes(1);
});

it("checks the current document on an early click and refuses a deleted target", () => {
  const first = button();
  type("Test ");
  act(() => first.click());
  expect(jumpToBlock).toHaveBeenCalledWith(editor, 11);
  act(() => { editor.commands.deleteRange({ from: 11, to: 14 }); });
  act(() => first.click());
  expect(jumpToBlock).toHaveBeenCalledTimes(1);
  expect(host.textContent).not.toContain("Kratica bez punog naziva");
});

it("updates changed counts and preferences and drops pending work after unmount", () => {
  type("ABC ");
  settle();
  expect(host.textContent).toContain(t.all(3));
  localStorage.setItem(settingsKey, JSON.stringify({ enabled: [] }));
  act(() => { window.dispatchEvent(new Event(HELP_CHANGED)); });
  expect(host.textContent).toBe(t.none);
  localStorage.removeItem(settingsKey);
  act(() => { window.dispatchEvent(new Event(HELP_CHANGED)); });
  expect(host.textContent).toContain(t.all(3));
  const scan = vi.spyOn(hints, "findHints");
  type("Kraj ");
  act(() => root.render(null));
  settle();
  window.dispatchEvent(new Event(HELP_CHANGED));
  expect(scan).not.toHaveBeenCalled();
});
