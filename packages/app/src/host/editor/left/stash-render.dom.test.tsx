// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import * as left from "./use-left";
import { act, Profiler } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { BareEditorProvider } from "@/components/editor/LocalDocument";
import { createEditorExtensions } from "../../../../../editor-core/src/editor/schema";
import { Stash } from "./LeftSectionsHost";
import { storageKey } from "./left-model";
import { leftHr as t } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("keeps the stash still while typing and takes the selection at the click, even before a delayed panel read", async () => {
  vi.useFakeTimers();
  const workId = "stash-render";
  const host = document.createElement("div");
  const root = createRoot(host);
  const editor = new Editor({
    element: document.createElement("div"), extensions: createEditorExtensions(),
    content: { type: "doc", content: [
      { type: "heading", attrs: { level: 1 }, content: [{ type: "text", text: "Uvod" }] },
      { type: "paragraph", content: [{ type: "text", text: "Prva druga" }] },
    ] },
  });
  const rendered = vi.fn();
  const stash = () => host.querySelector("button")!;
  try {
    const renderPanel = () => act(async () => {
      root.render(<BareEditorProvider editor={editor}>
        <Profiler id="stash" onRender={rendered}><Stash workId={workId} /></Profiler>
      </BareEditorProvider>);
    });
    await renderPanel();
    // Saving status and other parent updates should not redraw an unchanged section.
    const read = vi.spyOn(left, "useDeviceValue");
    try {
      await renderPanel();
      expect(read).not.toHaveBeenCalled();
    } finally { read.mockRestore(); }
    rendered.mockClear();
    await act(async () => {
      editor.commands.insertContentAt(editor.state.doc.content.size - 1, " treća");
      await vi.advanceTimersByTimeAsync(450);
    });
    expect(editor.getText()).toContain("Prva druga treća");
    expect(rendered).not.toHaveBeenCalled();

    const start = editor.state.doc.child(0).nodeSize + 1;
    await act(async () => { editor.commands.setTextSelection({ from: start, to: start + 4 }); });
    expect(rendered).not.toHaveBeenCalled();
    await act(async () => {
      editor.commands.insertContentAt(editor.state.doc.content.size - 1, " četvrta");
      editor.commands.setTextSelection({ from: start + 5, to: start + 10 });
      stash().click();
    });
    expect(host.querySelector("li span")?.textContent).toBe("druga");
    expect(editor.getText()).toContain("Prva  treća četvrta");
    await act(async () => { stash().click(); });
    expect(host.querySelector('[role="status"]')?.textContent).toBe(t.stash.selectFirst);
    await act(async () => { editor.setEditable(false, false); });
    expect(stash().disabled).toBe(true);
    await act(async () => { editor.setEditable(true, false); });
    expect(stash().disabled).toBe(false);
  } finally {
    act(() => root.unmount());
    editor.destroy();
    localStorage.removeItem(storageKey("stash", workId));
    vi.useRealTimers();
  }
});
