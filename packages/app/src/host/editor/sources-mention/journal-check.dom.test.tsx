// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { createEditorExtensionsV2 } from "@/editor";
import { journalCheckHr as journal } from "./journal-check.hr";

let editor: Editor;
vi.mock("@/components/editor/LocalDocument", () => ({
  useLocalEditor: () => editor, useLocalSignedOut: () => false,
  useLocalIsolatedEditIfAny: () => null, useLocalDocumentId: () => "demo",
}));
const { LiteratureList } = await import("./LiteratureList");
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function () { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function () { this.removeAttribute("open"); };

it.each(["article", "book"])("gives optional advice only for articles when editing a %s", async (type) => {
  const source = {
    id: crypto.randomUUID(), title: "Ogledni rad", year: 2026,
    authors: [{ kind: "organization", name: "Ogledni institut" }], type,
    ...(type === "article" ? { journal: "Ogledni časopis" } : { publisher: "Nakladnik", place: "Grad" }),
  };
  editor = new Editor({ extensions: createEditorExtensionsV2(), content: {
    type: "doc", attrs: { sources: [source] }, content: [{ type: "paragraph", attrs: { nodeId: crypto.randomUUID() } }],
  } });
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const click = async (text: string) => {
    const button = [...host.querySelectorAll("button")].find((b) => b.textContent === text)!;
    await act(async () => button.click());
  };
  try {
    await act(async () => root.render(<LiteratureList />));
    await click("Cijeli rad");
    await click("Detalji");
    const note = () => host.querySelector(`dialog[open] [role="note"][aria-label="${journal.title}"]`);
    expect(!!note()).toBe(type === "article");
    if (type === "article") {
      expect(note()?.textContent).toContain("skrivene naknade");
      expect(note()?.textContent).toContain("nije dokaz");
      expect(note()?.textContent).toContain("fakultetskoj knjižnici");
      await click("Spremi izmjene");
      expect(host.querySelector("dialog[open]")).toBeNull();
    } else {
      const kind = host.querySelector<HTMLSelectElement>("dialog[open] select")!;
      for (const value of ["article", "book"]) {
        await act(async () => { kind.value = value; kind.dispatchEvent(new Event("change", { bubbles: true })); });
        expect(!!note()).toBe(value === "article");
      }
    }
    expect(editor.state.doc.attrs.sources).toEqual([source]);
  } finally {
    act(() => root.unmount());
    editor.destroy();
    host.remove();
  }
});
