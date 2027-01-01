// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";

import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { createEditorExtensionsV4 } from "../../../../../editor-core/src/editor/schema";
import { BoxList } from "./BoxList";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const box = (kind: string, words: string) => ({ type: "box", attrs: { kind }, content: [{ type: "paragraph", content: [{ type: "text", text: words }] }] });

it("lists definitions and theorems with their numbers and leads to the chosen one", async () => {
  vi.useFakeTimers();
  const host = document.createElement("div");
  const root = createRoot(host);
  const editor = new Editor({
    element: document.createElement("div"), enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: createEditorExtensionsV4(),
    content: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Uvod" }] }] },
  });
  try {
    await act(async () => { root.render(<BoxList editor={editor} />); });
    expect(host.textContent).toBe("");
    await act(async () => {
      editor.commands.insertContent([box("definition", "Kompost je zrela tvar."), box("theorem", "Prva tvrdnja."), box("theorem", "Druga tvrdnja.")]);
      await vi.advanceTimersByTimeAsync(450);
    });
    const rows = [...host.querySelectorAll("li")].map((row) => row.textContent);
    expect(rows).toEqual([expect.stringMatching(/^Definicija 1, Kompost je zrela/u), "Teorem 1, Prva tvrdnja.", "Teorem 2, Druga tvrdnja."]);
    await act(async () => { host.querySelectorAll<HTMLButtonElement>("li button")[2]!.click(); });
    expect(editor.state.selection.$from.parent.textContent).toBe("Druga tvrdnja.");
  } finally {
    await act(async () => { root.unmount(); });
    editor.destroy();
    vi.useRealTimers();
  }
});
