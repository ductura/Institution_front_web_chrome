// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { createEditorExtensionsV2 } from "@/editor";
import { bibliographyStudentHr as t } from "./messages.hr";
import { sourcesMentionHr } from "../../sources-mention/messages.hr";

let current: Editor | null = null;
vi.mock("@/components/editor/LocalDocument", () => ({ useLocalEditor: () => current, useLocalDocumentId: () => "", useLocalSignedOut: () => false }));
const { LiteratureList } = await import("../../sources-mention/LiteratureList");
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("keeps a selection made before opening Sources while the import dialog has focus", async () => {
  const title = "Primjer, A. (2022). Ogledna knjiga. Grad: Nakladnik.";
  const editor = new Editor({ extensions: createEditorExtensionsV2(), content: { type: "doc", attrs: { sources: [] },
    content: [{ type: "paragraph", attrs: { nodeId: crypto.randomUUID() },
      content: [{ type: "text", text: "A. " + title + " B." }] }] } });
  current = editor;
  const host = document.createElement("div");
  document.body.append(editor.view.dom, host);
  const root = createRoot(host);
  const click = async (label: string) => act(async () => {
    const button = [...host.querySelectorAll("button")].find((item) => item.textContent === label)!;
    button.focus();
    button.click();
  });
  const { showModal, close } = HTMLDialogElement.prototype;
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute("open"); };
  try {
    editor.view.focus();
    editor.commands.setTextSelection({ from: 4, to: 4 + title.length });
    const { doc, selection } = editor.state;
    await act(async () => root.render(createElement(LiteratureList)));
    await click(sourcesMentionHr.importSources);
    await click(t.plainList);
    await click(t.takeSelection);
    expect(host.querySelector<HTMLTextAreaElement>("dialog[open] textarea")?.value).toBe(title);
    expect(editor.state.doc).toBe(doc);
    expect(editor.state.selection.eq(selection)).toBe(true);
  } finally {
    act(() => root.unmount());
    HTMLDialogElement.prototype.showModal = showModal;
    HTMLDialogElement.prototype.close = close;
    host.remove();
    editor.view.dom.remove();
    editor.destroy();
    current = null;
  }
});
