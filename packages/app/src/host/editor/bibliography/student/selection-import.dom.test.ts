// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { Plugin } from "@tiptap/pm/state";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { expect, beforeAll, it, vi } from "vitest";
import { createEditorExtensionsV2 } from "@/editor";
import { readHeld, writeHeld } from "./source-held";
import { bibliographyStudentHr as t } from "./messages.hr";
import { sourcesMentionHr } from "../../sources-mention/messages.hr";

import { preloadLazyParts } from "../../../lazy-part";

// The windows below are loaded apart from the editor; here they are drawn at once.
beforeAll(preloadLazyParts);

let current: Editor | null = null;
vi.mock("@/client/time-machine", async load => ({
  ...await load<object>(), postTimeMachineCheckpoint: async () => ({ kind: "saved", revision: 1 }),
}));
vi.mock("@/components/editor/LocalDocument", () => ({
  useLocalEditor: () => current, useLocalDocumentId: () => "d", useLocalSignedOut: () => false,
  useLocalIsolatedEditIfAny: () => ({
    run: async (operation: (context: object) => Promise<boolean>) => operation({
      editor: current, before: { revision: 1 }, current: () => true,
      apply(tr: Editor["state"]["tr"]) {
        current!.view.dispatch(tr);
        return current!.state.doc.eq(tr.doc);
      },
    }),
  }),
}));
const { LiteratureList } = await import("../../sources-mention/LiteratureList");
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type ImportView = { editor: Editor; before: Editor["state"]; host: HTMLElement; title: string; click: (label: string) => Promise<void> };

async function withImport(check: (view: ImportView) => Promise<void>) {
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
    const before = editor.state;
    await act(async () => root.render(createElement(LiteratureList)));
    await click(sourcesMentionHr.importSources);
    await check({ editor, before, host, title, click });
  } finally {
    act(() => root.unmount());
    HTMLDialogElement.prototype.showModal = showModal;
    HTMLDialogElement.prototype.close = close;
    host.remove();
    editor.view.dom.remove();
    editor.destroy();
    current = null;
  }
}

it("keeps a selection made before opening Sources while the import dialog has focus", async () => {
  await withImport(async ({ editor, before, host, title, click }) => {
    const { doc, selection } = before;
    await click(t.plainList);
    await click(t.takeSelection);
    expect(host.querySelector<HTMLTextAreaElement>("dialog[open] textarea")?.value).toBe(title);
    expect(editor.state.doc).toBe(doc);
    expect(editor.state.selection.eq(selection)).toBe(true);
  });
});

it("keeps a refused batch available for retry without applying its incomplete records twice", async () => {
  await withImport(async ({ editor, host, click }) => {
    const batch = `@book{a, author={Primjer, Ana}, title={Ogledna knjiga}, year={2021}, publisher={Naklada}, address={Zagreb}}
@book{b, author={Uzorak, Iva}, title={Bez nakladnika}, year={2022}}`;
    const field = host.querySelector<HTMLTextAreaElement>("dialog[open] textarea")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field, batch);
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
    let attempts = 0;
    editor.registerPlugin(new Plugin({
      filterTransaction: (tr) => !tr.docChanged || ++attempts > 1,
    }));
    const before = editor.state.doc;
    const held = readHeld("d");
    try {
      await click(t.importRun);
      expect(attempts).toBe(1);
      expect(editor.state.doc).toBe(before);
      expect(field.value).toBe(batch);
      expect(host.textContent).toContain(t.importRefused);
      expect(host.textContent).not.toContain(t.imported(1, 0));
      expect(host.querySelector("[data-held-records]")).toBeNull();
      expect(readHeld("d")).toEqual(held);

      await click(t.importRun);
      expect(attempts).toBe(2);
      expect(editor.state.doc.attrs.sources).toEqual([expect.objectContaining({ title: "Ogledna knjiga" })]);
      expect(field.value).toBe("");
      expect(host.textContent).toContain(t.imported(1, 0) + t.importedIncomplete(1));
      expect(host.textContent).not.toContain(t.importRefused);
      expect(host.querySelector("[data-held-records]")?.textContent).toContain("Bez nakladnika");
    } finally {
      writeHeld("d", held);
    }
  });
});
