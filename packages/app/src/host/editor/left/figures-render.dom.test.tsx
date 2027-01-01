// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import * as left from "./use-left";
import { act, Profiler } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { BareEditorProvider } from "@/components/editor/LocalDocument";
import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { createEditorExtensionsV4 } from "../../../../../editor-core/src/editor/schema";
import { Figures } from "./LeftSectionsHost";
import { useFigureCount } from "./use-left";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("does not redraw figures for unrelated words but follows a moved footnote", async () => {
  vi.useFakeTimers();
  const host = document.createElement("div");
  const root = createRoot(host);
  const editor = new Editor({
    element: document.createElement("div"), enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: createEditorExtensionsV4(),
    content: { type: "doc", content: [
      { type: "heading", attrs: { level: 1 }, content: [{ type: "text", text: "Uvod" }] },
      { type: "paragraph", content: [{ type: "footnote", attrs: { text: "Bilješka" } }] },
      { type: "paragraph", content: [{ type: "text", text: "Tekst" }] },
    ] },
  });
  const rendered = vi.fn();
  const counted = vi.fn();
  function Count() {
    return <output>{useFigureCount(editor)}</output>;
  }
  const buttons = () => host.querySelectorAll<HTMLButtonElement>("li button:not([aria-label])");
  const settle = () => act(async () => { await vi.advanceTimersByTimeAsync(450); });
  try {
    const renderPanel = () => act(async () => {
      root.render(<BareEditorProvider editor={editor}>
        <Profiler id="figures" onRender={rendered}><Figures /></Profiler>
        <Profiler id="count" onRender={counted}><Count /></Profiler>
      </BareEditorProvider>);
    });
    await renderPanel();
    // Saving status and other parent updates should not redraw an unchanged section.
    const read = vi.spyOn(left, "useWorkFigures");
    try {
      await renderPanel();
      expect(read).not.toHaveBeenCalled();
    } finally { read.mockRestore(); }
    expect(host.querySelectorAll("li")).toHaveLength(1);
    // The note also has its own edit action, named by its number.
    expect(host.querySelector('li button[aria-label="Uredi fusnotu 1"]')?.textContent).toBe("Uredi");
    expect(host.querySelector("output")?.textContent).toBe("1");
    rendered.mockClear();
    counted.mockClear();
    act(() => { editor.commands.insertContentAt(editor.state.doc.content.size - 1, " riječ"); });
    await settle();
    expect(editor.getText()).toContain("Tekst riječ");
    expect(rendered).not.toHaveBeenCalled();

    const first = buttons()[0]!;
    act(() => { editor.commands.insertContentAt(2, " riječ"); });
    const moved = editor.state.doc.child(0).nodeSize + 1;
    const note = editor.state.doc.nodeAt(moved)!;
    expect(note.type.name).toBe("footnote");
    // Jump before a delayed panel read can update the old position.
    act(() => { first.click(); });
    expect(editor.state.selection.from).toBe(moved + 1);
    await settle();
    expect(rendered).not.toHaveBeenCalled();
    expect(counted).not.toHaveBeenCalled();
    expect(buttons()[0]).toBe(first);
    act(() => { first.click(); });
    expect(editor.state.selection.from).toBe(moved + 1);

    // Adding an identical note changes the visible list and its badge.
    act(() => { editor.view.dispatch(editor.state.tr.insert(editor.state.doc.content.size - 1, note)); });
    await settle();
    expect(rendered).toHaveBeenCalled();
    expect(counted).toHaveBeenCalled();
    expect(buttons()).toHaveLength(2);
    expect(host.querySelector("output")?.textContent).toBe("2");
    const second = buttons()[1]!;
    rendered.mockClear();
    counted.mockClear();
    act(() => { editor.commands.insertContentAt(2, " riječ"); });
    const last = editor.state.doc.content.size - 2;
    expect(editor.state.doc.nodeAt(last)?.eq(note)).toBe(true);
    act(() => { second.click(); });
    expect(editor.state.selection.from).toBe(last + 1);
    await settle();
    expect(rendered).not.toHaveBeenCalled();
    expect(counted).not.toHaveBeenCalled();
    expect(buttons()[1]).toBe(second);

    const earlier = editor.state.doc.child(0).nodeSize + 1;
    act(() => { editor.commands.deleteRange({ from: last, to: last + 1 }); });
    // A changed list cannot resolve a stale button against a different entry.
    act(() => { editor.commands.setTextSelection(2); });
    act(() => { second.click(); });
    expect(editor.state.selection.from).toBe(2);
    await settle();
    expect(buttons()).toHaveLength(1);
    expect(host.querySelector("output")?.textContent).toBe("1");
    act(() => { editor.commands.deleteRange({ from: earlier, to: earlier + 1 }); });
    await settle();
    expect(host.querySelectorAll("li")).toHaveLength(0);
    expect(host.querySelector("output")?.textContent).toBe("0");
  } finally {
    act(() => root.unmount());
    editor.destroy();
    vi.useRealTimers();
  }
});

it("places the caret after the requested table when two tables are adjacent", async () => {
  const rootNode = document.createElement("div");
  const root = createRoot(rootNode);
  const table = (nodeId: string) => ({ type: "table", attrs: { nodeId, header: false, stripes: false, landscape: false, rows: [["A", "B"]] } });
  const editor = new Editor({
    element: document.createElement("div"), enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: createEditorExtensionsV4(),
    content: { type: "doc", content: [
      { type: "heading", attrs: { level: 1 }, content: [{ type: "text", text: "Uvod" }] },
      table("first"), table("second"), { type: "paragraph" },
    ] },
  });
  try {
    await act(async () => root.render(<BareEditorProvider editor={editor}><Figures /></BareEditorProvider>));
    const buttons = rootNode.querySelectorAll<HTMLButtonElement>("li button");
    expect(buttons).toHaveLength(2);
    const original = editor.state.doc;
    for (const index of [1, 0]) {
      act(() => { buttons[index]!.click(); });
      expect(editor.state.selection.from).toBe(original.child(0).nodeSize + index + 1);
      expect(editor.state.selection.empty).toBe(true);
      expect(editor.state.doc).toBe(original);
    }
  } finally {
    act(() => root.unmount());
    editor.destroy();
  }
});
