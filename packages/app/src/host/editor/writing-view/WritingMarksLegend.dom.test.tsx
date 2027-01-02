// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { requestDialog } from "@/components/editor/commands/dialog-request";
import { createEditorExtensionsV5 } from "@/editor";
import { MarksHost } from "../marks/MarksHost";
import { marksKey, writingMarks } from "./marks";

let editor: Editor;
vi.mock("@/components/editor/LocalDocument", () => ({ useLocalEditor: () => editor }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function () { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function () { this.removeAttribute("open"); };

it("explains all nine symbols in the marks dialog only while formatting marks are on", () => {
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  editor = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV5(),
    content: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Moj tekst" }] }] } });
  const open = () => {
    act(() => { expect(requestDialog("marks")).toBe(true); });
    return document.querySelector("dialog[open]")!;
  };
  const close = () => act(() => {
    document.querySelector("dialog[open]")!.dispatchEvent(new Event("cancel", { cancelable: true }));
  });
  try {
    act(() => root.render(<MarksHost />));
    expect(open().textContent).not.toContain("Znakovi oblikovanja");
    close();
    editor.registerPlugin(writingMarks());
    const before = editor.getJSON();
    const legend = open().querySelector('section[aria-labelledby]')!;
    expect(legend.querySelector("h3")?.textContent).toBe("Znakovi oblikovanja");
    const icons = [...legend.querySelectorAll('[role="img"]')];
    expect(icons.map(icon => icon.getAttribute("data-mark-example"))).toEqual(["space", "fixed", "tab", "end", "line-break", "page-break", "soft-hyphen", "fixed-hyphen", "zero-width"]);
    expect(icons.every(icon => icon.getAttribute("aria-label"))).toBe(true);
    expect(legend.textContent).toContain("Razmak nulte širine");
    expect(editor.getJSON()).toEqual(before);
    close();
    editor.unregisterPlugin(marksKey);
    expect(open().textContent).not.toContain("Znakovi oblikovanja");
  } finally {
    act(() => root.unmount());
    editor.destroy();
    host.remove();
  }
});
