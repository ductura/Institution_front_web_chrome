// @vitest-environment jsdom
// IDE-R13: the status bar's counts are read from the open text. Invented text only.
import { Editor } from "@tiptap/core";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";

import { createEditorExtensionsV3 } from "../../../../../editor-core/src/editor/schema";
import { commentHighlightKey, commentHighlightPlugin } from "../../../../../editor-core/src/editor/comment-anchor";
import { barCounts, StatusCounts } from "./StatusCounts";
import { statusHostHr } from "./messages.hr";

describe("bar counts (IDE-R13)", () => {
  it("counts citations, places for review and comments", () => {
    const editor = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV3(), content: { type: "doc", content: [
      { type: "paragraph", content: [{ type: "text", text: "Prvo [?] pa [izvor] kraj." }] }] } });
    expect(barCounts(editor)).toEqual({ cites: 0, holes: 2, comments: 0 });
    editor.destroy();
  });

  it("writes the words in Croatian plurals", () => {
    const { cites, comments } = statusHostHr.counts;
    expect([cites(1), cites(3), cites(5), comments(1), comments(2)]).toEqual(["navod", "navoda", "navoda", "komentar", "komentara"]);
  });
});

describe("IDE-B11 status counts", () => {
  it("reuses the document scan until the text changes", () => {
    const editor = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV3() });
    try {
      barCounts(editor);
      const scan = vi.spyOn(editor.state.doc, "descendants");
      barCounts(editor);
      expect(scan).not.toHaveBeenCalled();
      scan.mockRestore();
      editor.commands.insertContent({ type: "citation", attrs: { sourceId: "11111111-aaaa-4aaa-8aaa-aaaaaaaaaaaa" } });
      expect(barCounts(editor).cites).toBe(1);
    } finally { editor.destroy(); }
  });

  it("renders only the changed counter while typing and removing a review mark", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    const editor = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV3() });
    const host = document.createElement("div");
    const root = createRoot(host);
    const cites = vi.spyOn(statusHostHr.counts, "cites");
    const comments = vi.spyOn(statusHostHr.counts, "comments");
    const holes = vi.spyOn(statusHostHr.counts, "holes");
    const type = (text: string) => act(async () => {
      for (const letter of text) editor.commands.insertContent(letter);
      await vi.advanceTimersByTimeAsync(500);
    });
    try {
      await act(async () => { root.render(<StatusCounts editor={editor} />); });
      for (const label of [cites, comments, holes]) label.mockClear();
      await type("Primjer ");
      expect(editor.getText()).toContain("Primjer");
      expect(holes).not.toHaveBeenCalled();
      await type("[?]");
      expect(holes).toHaveBeenCalledWith(1);
      await act(async () => {
        editor.commands.deleteRange({ from: editor.state.selection.from - 1, to: editor.state.selection.from });
        await vi.advanceTimersByTimeAsync(500);
      });
      expect(holes).toHaveBeenLastCalledWith(0);
      expect(cites).not.toHaveBeenCalled();
      expect(comments).not.toHaveBeenCalled();
    } finally {
      act(() => root.unmount());
      for (const label of [cites, comments, holes]) label.mockRestore();
      editor.destroy();
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
  });

  it("skips unchanged parent renders but follows comments, review marks and editor replacement", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    const make = () => new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV3(), content: "<p>Primjer</p>" });
    const first = make(), second = make();
    first.registerPlugin(commentHighlightPlugin());
    const container = document.createElement("div");
    const root = createRoot(container);
    const label = vi.spyOn(statusHostHr.counts, "cites");
    const show = (editor: Editor | null) => act(() => { root.render(<StatusCounts editor={editor} />); });
    const count = (key: string) => container.querySelector(`[data-status-count="${key}"]`)?.textContent;
    try {
      await show(first);
      await act(async () => { await vi.advanceTimersByTimeAsync(500); });
      expect(count("comments")).toMatch(/^0 /);
      label.mockClear();
      await show(first);
      expect(label).not.toHaveBeenCalled();
      const doc = first.state.doc;
      await act(async () => { first.view.dispatch(first.state.tr.setMeta(commentHighlightKey, [{ from: 1, to: 4 }])); });
      expect(first.state.doc).toBe(doc);
      expect(barCounts(first).comments).toBe(1);
      expect(count("comments")).toMatch(/^1 /);
      await act(async () => { first.view.dispatch(first.state.tr.setMeta(commentHighlightKey, [])); });
      expect(count("comments")).toMatch(/^0 /);
      await act(async () => {
        first.commands.insertContent("[?] ");
        await vi.advanceTimersByTimeAsync(500);
      });
      expect(count("holes")).toMatch(/^1 /);
      await show(second);
      expect(count("holes")).toMatch(/^0 /);
      await show(null);
      expect(container.textContent).toBe("");
    } finally {
      act(() => { root.unmount(); });
      label.mockRestore();
      first.destroy();
      second.destroy();
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
  });
});
