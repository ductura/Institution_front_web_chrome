// @vitest-environment jsdom
import { history, undo, undoDepth } from "@tiptap/pm/history";
import { Schema } from "@tiptap/pm/model";
import { EditorState } from "@tiptap/pm/state";
import { EditorView } from "@tiptap/pm/view";
import { afterEach, expect, it, vi } from "vitest";

import { codeViewPlugin } from "./code-view";
import * as highlight from "./highlight";

const gate = vi.hoisted(() => {
  let release!: () => void;
  const wait = new Promise<void>((done) => { release = done; });
  return { wait, release, requested: vi.fn() };
});
vi.mock("./highlight-engine", async () => {
  gate.requested();
  await gate.wait;
  return { defaultEngine: (code: string) => code.replace("const", '<span class="hljs-keyword">const</span>') };
});

const schema = new Schema({ nodes: {
  doc: { content: "block+" },
  codeBlock: { group: "block", content: "text*", code: true, attrs: { language: { default: null } } },
  text: {},
} });
const views: EditorView[] = [];
function mount(text: string, language: string | null = "javascript") {
  const block = schema.node("codeBlock", { language }, text ? schema.text(text) : undefined);
  const state = EditorState.create({ doc: schema.node("doc", null, [block]), plugins: [history(), codeViewPlugin(() => undefined)] });
  const view = new EditorView(document.body, { state });
  views.push(view);
  return view;
}
afterEach(() => {
  for (const view of views.splice(0)) if (!view.isDestroyed) view.destroy();
  vi.restoreAllMocks();
});

it("does not fetch grammars for empty, unrecognised or oversized listings", () => {
  const load = vi.spyOn(highlight, "loadHighlightEngine");
  mount("");
  mount("let a", null);
  mount("let b", "unknown");
  mount("x".repeat(highlight.MAX_HIGHLIGHT_CODE_UNITS + 1));
  expect(load).not.toHaveBeenCalled();
});

it("keeps the plain listing editable on a failed load", async () => {
  vi.spyOn(highlight, "loadHighlightEngine").mockRejectedValueOnce(new Error("offline"));
  const view = mount("let a");
  await Promise.resolve();
  view.dispatch(view.state.tr.insertText("b", 5, 6));
  expect(view.dom.querySelector("code")?.textContent).toBe("let b");
  expect(view.dom.querySelector("[data-code-title]")?.textContent).toContain("Ispis 1.");
  expect(undoDepth(view.state)).toBe(1);
});

it("paints only the current text after a delayed load without stealing focus or changing history", async () => {
  expect(gate.requested).not.toHaveBeenCalled();
  const closed = mount("const a = 1;");
  const removed = mount("const x = 1;");
  const view = mount("");
  view.dispatch(view.state.tr.insertText("let b = 2;", 1));
  await vi.waitFor(() => expect(gate.requested).toHaveBeenCalledOnce());
  closed.destroy();
  const late = vi.spyOn(closed, "dispatch");
  removed.dispatch(removed.state.tr.delete(1, removed.state.doc.firstChild!.nodeSize - 1));
  const blank = vi.spyOn(removed, "dispatch");
  view.dispatch(view.state.tr.insertText("const", 1, 4));
  view.focus();
  const { doc, selection } = view.state;
  const depth = undoDepth(view.state);
  expect(view.dom.querySelector("code")?.textContent).toBe("const b = 2;");
  expect(view.dom.querySelector(".hljs-keyword")).toBeNull();
  gate.release();
  await vi.dynamicImportSettled();
  expect(view.dom.querySelector(".hljs-keyword")?.textContent).toBe("const");
  expect(view.state.doc).toBe(doc);
  expect(view.state.selection.eq(selection)).toBe(true);
  expect(view.hasFocus()).toBe(true);
  expect(undoDepth(view.state)).toBe(depth);
  expect(undo(view.state, view.dispatch)).toBe(true);
  expect(view.state.doc.textContent).not.toBe("const b = 2;");
  expect(late).not.toHaveBeenCalled();
  expect(blank).not.toHaveBeenCalled();
});
