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
  const write = async (position: number) => {
    await act(async () => {
      editor.commands.insertContentAt(position, " riječ");
      await vi.advanceTimersByTimeAsync(450);
    });
  };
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
    expect(host.querySelector("output")?.textContent).toBe("1");
    rendered.mockClear();
    counted.mockClear();
    await write(editor.state.doc.content.size - 1);
    expect(editor.getText()).toContain("Tekst riječ");
    expect(rendered).not.toHaveBeenCalled();

    await write(2);
    expect(rendered).toHaveBeenCalled();
    expect(counted).not.toHaveBeenCalled();
    const moved = editor.state.doc.child(0).nodeSize + 1;
    expect(editor.state.doc.nodeAt(moved)?.type.name).toBe("footnote");
    await act(async () => { host.querySelector("button")!.click(); });
    expect(editor.state.selection.from).toBe(moved + 1);

    await act(async () => {
      editor.commands.deleteRange({ from: moved, to: moved + 1 });
      await vi.advanceTimersByTimeAsync(450);
    });
    expect(host.querySelectorAll("li")).toHaveLength(0);
    expect(host.querySelector("output")?.textContent).toBe("0");
  } finally {
    act(() => root.unmount());
    editor.destroy();
    vi.useRealTimers();
  }
});
