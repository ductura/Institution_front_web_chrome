// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { createEditorExtensionsV3 } from "../../../../../editor-core/src/editor/schema";
import { HELP_CHANGED, holdWorkKey, settingsKey, workHelpKey } from "../../../../../../src/components/editor/help/preferences";
import { hintsPlugin, KEY, REFRESH } from "../hints/hints-plugin";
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

it("reads the choice saved for the open work, not only the device's", () => {
  const key = workHelpKey("s", "w")!;
  const release = holdWorkKey(key);
  localStorage.setItem(key, JSON.stringify({ enabled: [], level: "custom" }));
  act(() => { window.dispatchEvent(new Event(HELP_CHANGED)); });
  expect(host.textContent).toBe(t.none);
  release();
});

it("honours a transition accepted in memory without another edit or storage write", () => {
  const transOk = new Set<string>();
  editor.registerPlugin(hintsPlugin(() => ({ enabled: new Set(["trans"]), glossary: [], transOk }), () => true));
  act(() => {
    editor.commands.setContent({ type: "doc", content: [
      { type: "paragraph", content: [{ type: "text", text: "Školske knjižnice imaju malo novih naslova." }] },
      { type: "paragraph", content: [{ type: "text", text: "Roditelji navečer rijetko pričaju priče djeci." }] },
    ] });
  });
  settle();
  const previous = button();
  expect(previous.textContent).toBe("Prijelaz");
  const transition = KEY.getState(editor.state)?.hints.find(h => h.kind === "trans");
  if (!transition) throw new Error("Missing transition");
  transOk.add(transition.key);
  const doc = editor.state.doc;
  act(() => {
    editor.view.dispatch(editor.state.tr.setMeta(REFRESH, true).setMeta("addToHistory", false));
    previous.click();
  });
  expect(editor.state.doc).toBe(doc);
  expect(jumpToBlock).not.toHaveBeenCalled();
  expect(host.textContent).toBe(t.none);
});

it("updates a changed count during sustained typing without redrawing unchanged rows", () => {
  const draw = vi.spyOn(t, "all");
  type("ABC ");
  for (let i = 0; i < 32; i++) {
    act(() => { vi.advanceTimersByTime(100); });
    type("a");
    if (i === 16) expect(host.textContent).toContain("Sve napomene (3)");
  }
  settle();
  expect(draw).toHaveBeenCalledTimes(1);
});

function twoTransitions() {
  const transOk = new Set<string>();
  editor.registerPlugin(hintsPlugin(() => ({ enabled: new Set(["trans"]), glossary: [], transOk }), () => true));
  act(() => {
    editor.commands.setContent({ type: "doc", content: [
      "Školske knjižnice imaju malo novih naslova.",
      "Roditelji navečer rijetko pričaju priče djeci.",
      "Proljetne kiše povećavaju razinu rijeka na sjeveru.",
    ].map(text => ({ type: "paragraph", content: [{ type: "text", text }] })) });
  });
  settle();
  const transitions = KEY.getState(editor.state)!.hints.filter(h => h.kind === "trans");
  expect(transitions).toHaveLength(2);
  transOk.add(transitions[0]!.key);
  return () => editor.view.dispatch(editor.state.tr.setMeta(REFRESH, true).setMeta("addToHistory", false));
}

it("does not redirect an old button to the next transition with the same label", () => {
  const accept = twoTransitions();
  const old = button();
  act(() => { accept(); old.click(); });
  expect(jumpToBlock).not.toHaveBeenCalled();
  act(() => button().click());
  expect(jumpToBlock).toHaveBeenCalledWith(editor, KEY.getState(editor.state)!.hints[0]!.from);
});

it("retains in-memory approvals while typing elsewhere before the plugin refresh", () => {
  const accept = twoTransitions();
  act(accept);
  expect(host.textContent).toContain(t.all(1));
  act(() => { editor.commands.setTextSelection(1); });
  type("Primjer ");
  act(() => { vi.advanceTimersByTime(180); });
  act(() => button().click());
  expect(host.textContent).toContain(t.all(1));
  expect(jumpToBlock).toHaveBeenCalledWith(editor, KEY.getState(editor.state)!.hints[0]!.from);
});

it("drops pending work and uses the new editor's positions after switching editors", () => {
  type("Novi tekst ");
  const next = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV3(),
    content: { type: "doc", content: [{ type: "paragraph", attrs: { nodeId: "11111111-1111-4111-8111-111111111111" }, content: [{ type: "text", text: "Ovdje XYZ." }] }] } });
  try {
    act(() => root.render(<ChapterHints editor={next} scope="s" workId="next" />));
    const scan = vi.spyOn(hints, "findHints");
    type("ABC ");
    act(() => { vi.advanceTimersByTime(1800); });
    act(() => button().click());
    expect(scan).not.toHaveBeenCalled();
    expect(jumpToBlock).toHaveBeenCalledWith(next, 7);
  } finally {
    act(() => root.render(null));
    next.destroy();
  }
});
