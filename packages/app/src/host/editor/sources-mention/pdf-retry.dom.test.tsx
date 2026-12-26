// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { Plugin } from "@tiptap/pm/state";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { createEditorExtensionsV2 } from "@/editor";
import { quickSourceHr as t } from "@/components/editor/sources/quick-source/messages.hr";

let editor: Editor;
const file = new File(["%PDF"], "primjer.pdf", { type: "application/pdf" });
const draft = { type: "book", title: "Drugi izvor", year: 2026, place: "Grad", publisher: "Naklada",
  authors: [{ kind: "organization", name: "Institut" }] };
vi.mock("@/components/editor/LocalDocument", () => ({ useLocalEditor: () => editor, useLocalSignedOut: () => false }));
vi.mock("../bibliography/import/PdfSourcePreview", () => ({
  PdfSourcePreview: ({ choose }: { choose: (query: string, pdf: File) => void }) =>
    <button onClick={() => choose("Ogledni vrt", file)}>PDF</button>,
}));
vi.mock("@/components/editor/sources/quick-source/server-lookup", () => ({
  createSourceLookup: () => async () => ({ status: "found", draft }),
  createSourceSearch: () => async () => [{ draft: { ...draft, title: "Ogledni vrt" } }, { draft }],
}));
const { LiteratureList } = await import("./LiteratureList");
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let dispose = () => {};
afterEach(() => dispose());

const change = (input: HTMLInputElement, value: string) => act(async () => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
});

async function openPdf() {
  editor = new Editor({ extensions: createEditorExtensionsV2(), content: { type: "doc", attrs: { sources: [] },
    content: [{ type: "paragraph", attrs: { nodeId: crypto.randomUUID() } }] } });
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const { showModal, close } = HTMLDialogElement.prototype;
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
  dispose = () => {
    act(() => root.unmount());
    Object.assign(HTMLDialogElement.prototype, { showModal, close });
    host.remove();
    editor.destroy();
  };
  const dialog = () => host.querySelector<HTMLDialogElement>("dialog[open]")!;
  const click = (label: string) => act(async () => {
    [...host.querySelectorAll("button")].find((item) => item.textContent === label)!.click();
  });
  await act(async () => root.render(<LiteratureList />));
  await click("PDF");
  const checkbox = () => dialog().querySelector<HTMLInputElement>("input[type=checkbox]")!;
  expect(checkbox().checked).toBe(true);
  return { dialog, click, checkbox };
}

it.each(["Novo djelo", "10.9999/Drugi"])("requires a fresh attachment choice after changing the query to %s", async (query) => {
  const { dialog, click, checkbox } = await openPdf();
  await change(dialog().querySelector("input")!, query);
  expect(checkbox().checked).toBe(false);
  await click(t.lookup);
  if (query === "Novo djelo") await act(async () => dialog().querySelectorAll<HTMLButtonElement>("li button")[1]!.click());
  expect([...dialog().querySelectorAll("input")].some((i) => i.value === draft.title)).toBe(true);
  expect(checkbox().checked).toBe(false);
  await act(async () => checkbox().click());
  expect(checkbox().checked).toBe(true);
});

it("keeps the corrected form and reports rejection inside the dialog until a retry succeeds", async () => {
  const { dialog, click } = await openPdf();
  await click(t.lookup);
  await act(async () => dialog().querySelectorAll<HTMLButtonElement>("li button")[1]!.click());
  const title = "Moj ručni ispravak";
  await change([...dialog().querySelectorAll("input")].find((i) => i.value === draft.title)!, title);
  let locked = true;
  editor.registerPlugin(new Plugin({ filterTransaction: (tr) => !locked || !tr.docChanged }));
  const submit = () => act(async () => dialog().querySelector<HTMLButtonElement>("form:last-child button[type=submit]")!.click());
  await submit();
  expect(editor.state.doc.attrs.sources).toEqual([]);
  expect(dialog()).not.toBeNull();
  expect([...dialog().querySelectorAll("[role=alert]")].some((a) => a.textContent?.trim())).toBe(true);
  expect([...dialog().querySelectorAll("input")].some((i) => i.value === title)).toBe(true);
  locked = false;
  await submit();
  expect(editor.state.doc.attrs.sources).toMatchObject([{ title }]);
  expect(dialog()).toBeNull();
});
