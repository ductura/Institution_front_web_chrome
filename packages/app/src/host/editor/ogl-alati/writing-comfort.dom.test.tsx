// @vitest-environment jsdom
// ED-POB-59: the paragraph focus only marks the view, and the break reminder is a timer that sends nothing.
import { Editor } from "@tiptap/core";
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";

import { createEditorExtensionsV3 } from "../../../../../editor-core/src/editor/schema";
import { readingSettingsHr as t } from "../reading-settings/messages.hr";
import BreakReminder from "./BreakReminder";
import { mountParagraphFocus } from "./paragraph-focus";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const paragraph = (text: string) => ({ type: "paragraph", content: [{ type: "text", text }] });

describe("writing comfort (ED-POB-59)", () => {
  it("marks only the block with the caret, without changing the document", () => {
    const editor = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV3(), content: { type: "doc", content: [paragraph("Prvi."), paragraph("Drugi.")] } });
    const before = editor.state.doc;
    const marked = () => [...editor.view.dom.querySelectorAll(".ductura-current-block")].map((el) => el.textContent);
    const stop = mountParagraphFocus(editor);
    editor.commands.setTextSelection(10);
    expect(marked()).toEqual(["Drugi."]);
    expect(editor.view.dom.hasAttribute("data-paragraph-focus")).toBe(true);
    stop();
    expect(marked()).toEqual([]);
    expect(editor.view.dom.hasAttribute("data-paragraph-focus")).toBe(false);
    expect(editor.state.doc.eq(before)).toBe(true);
    editor.destroy();
  });

  it("keeps only the caret's sentence clear, without changing the document", () => {
    const editor = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV3(), content: { type: "doc", content: [paragraph("Prva, npr. ova. Druga je ovdje. Treća."), paragraph("Drugi odlomak.")] } });
    const before = editor.state.doc;
    const dimmed = () => [...editor.view.dom.querySelectorAll(".ductura-dim")].map((el) => el.textContent);
    const stop = mountParagraphFocus(editor, "sentence");
    editor.commands.setTextSelection(20);
    expect(dimmed()).toEqual(["Prva, npr. ova. ", " Treća."]);
    editor.commands.setTextSelection(3);
    expect(dimmed()).toEqual([" Druga je ovdje. Treća."]);
    stop();
    expect(dimmed()).toEqual([]);
    expect(editor.state.doc.eq(before)).toBe(true);
    editor.destroy();
  });

  it("keeps the finished sentence clear after its space, until the next letter", () => {
    const editor = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV3(), content: { type: "doc", content: [paragraph("Prva. Druga.")] } });
    const dimmed = () => [...editor.view.dom.querySelectorAll(".ductura-dim")].map((el) => el.textContent?.trim()).filter(Boolean);
    const stop = mountParagraphFocus(editor, "sentence");
    editor.commands.setTextSelection(editor.state.doc.content.size - 1);
    editor.commands.insertContent(" ");
    expect(dimmed()).toEqual(["Prva."]);
    editor.commands.insertContent("T");
    expect(dimmed()).toEqual(["Prva. Druga."]);
    stop();
    editor.destroy();
  });

  it("says it is time for a break after the chosen minutes, and calls nothing", async () => {
    vi.useFakeTimers();
    const fetched = vi.fn();
    vi.stubGlobal("fetch", fetched);
    const host = document.createElement("div");
    const root = createRoot(host);
    act(() => root.render(h(BreakReminder, { minutes: 30 })));
    act(() => void vi.advanceTimersByTime(29 * 60000));
    expect(host.textContent).toBe("");
    act(() => void vi.advanceTimersByTime(60000));
    expect(host.textContent).toContain(t.pause.text(30));
    act(() => host.querySelector("button")!.click());
    expect(host.textContent).toBe("");
    expect(fetched).not.toHaveBeenCalled();
    act(() => root.unmount());
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
});
