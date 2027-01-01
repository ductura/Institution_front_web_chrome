// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { createEditorExtensionsV2 } from "@/editor";
import { sourcesMentionHr as t } from "./messages.hr";

let editor: Editor;
// The device store is tested where it lives (src/client/source-pdf-store.test.ts); here it is a map that outlives the list.
const device = vi.hoisted(() => new Map<string, File>());
vi.mock("@/client/source-pdf-store", () => ({
  keepSourcePdf: async (_person: string, work: string, id: string, pdf: File) => { device.set(`${work} ${id}`, pdf); return true; },
  readSourcePdf: async (_person: string, work: string, id: string) => device.get(`${work} ${id}`) ?? null,
  dropSourcePdf: async (_person: string, work: string, id: string) => { device.delete(`${work} ${id}`); },
}));
const file = new File(["%PDF"], "primjer.pdf", { type: "application/pdf" });
const draft = { type: "book", title: "Ogledni vrt", year: 2026, place: "Grad", publisher: "Nakladnik",
  authors: [{ kind: "organization", name: "Ogledni institut" }] };
vi.mock("@/components/editor/LocalDocument", () => ({ useLocalEditor: () => editor, useLocalSignedOut: () => false }));
vi.mock("../bibliography/import/PdfSourcePreview", () => ({
  PdfSourcePreview: ({ choose }: { choose: (query: string, pdf: File) => void }) =>
    <button onClick={() => choose(draft.title, file)}>PDF</button>,
}));
vi.mock("@/components/editor/sources/quick-source/QuickSource", () => ({
  QuickSource: ({ attachment, onSubmit }: { attachment: ReactNode; onSubmit: (data: typeof draft) => void }) =>
    <>{attachment}<button onClick={() => onSubmit(draft)}>Dodaj</button></>,
}));
vi.mock("../pdf-reader/PdfReaderHost", () => ({
  AttachedPdfReader: (props: { file: File; source: { id: string } }) =>
    <span data-reader={props.source.id}>{props.file.name}</span>,
}));
const { LiteratureList } = await import("./LiteratureList");
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it.each([true, false])("keeps the PDF only with the confirmed source when attachment is %s", async (attach) => {
  editor = new Editor({ extensions: createEditorExtensionsV2(), content: { type: "doc", attrs: { sources: [] },
    content: [{ type: "paragraph", attrs: { nodeId: crypto.randomUUID() } }] } });
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const { showModal, close } = HTMLDialogElement.prototype;
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute("open"); };
  const click = async (label: string) => {
    const button = [...host.querySelectorAll("button")].find((b) => b.textContent === label);
    expect(button, label).toBeDefined();
    await act(async () => button!.click());
  };
  try {
    await act(async () => root.render(<LiteratureList assignmentId={work} />));
    await click("Cijeli rad");
    await click("PDF");
    expect(editor.state.doc.attrs.sources).toEqual([]);
    if (!attach) await act(async () => host.querySelector<HTMLInputElement>("dialog[open] input[type=checkbox]")!.click());
    await click("Dodaj");
    const [{ id }] = editor.state.doc.attrs.sources;
    expect(editor.state.doc.attrs.sources).toEqual([{ id, ...draft }]);
    expect(JSON.stringify(editor.getJSON())).not.toContain(file.name);
    await click("Detalji");
    const reader = () => host.querySelector(`[data-reader="${id}"]`);
    if (attach) {
      expect(reader()?.textContent).toBe(file.name);
      expect(device.get(`${work} ${id}`)).toBe(file);
      await click(t.detachPdf);
      expect(document.activeElement?.textContent).toBe(t.pdfDetached);
    }
    expect(reader()).toBeNull();
    expect(editor.state.doc.attrs.sources).toEqual([{ id, ...draft }]);
  } finally {
    act(() => root.unmount());
    HTMLDialogElement.prototype.showModal = showModal;
    HTMLDialogElement.prototype.close = close;
    host.remove();
    editor.destroy();
  }
});

const work = "00000000-0000-4000-8000-00000000d001";
afterEach(() => {
  device.clear();
  vi.unstubAllGlobals();
});

it("opens the same PDF after the work is opened again, from the device and without the network (ED-POB-109)", async () => {
  vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new TypeError("offline"))));
  const id = "00000000-0000-4000-8000-00000000c0a1";
  const open = () => new Editor({ extensions: createEditorExtensionsV2(), content: { type: "doc",
    attrs: { sources: [{ id, ...draft }] }, content: [{ type: "paragraph" }] } });
  const { showModal, close } = HTMLDialogElement.prototype;
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute("open"); };
  const host = document.createElement("div");
  document.body.append(host);
  let root = createRoot(host);
  const click = async (label: string) => {
    const button = [...host.querySelectorAll("button")].find((b) => b.textContent === label);
    expect(button, label).toBeDefined();
    await act(async () => button!.click());
  };
  const reader = () => host.querySelector(`[data-reader="${id}"]`);
  const show = async () => {
    editor = open();
    await act(async () => root.render(<LiteratureList assignmentId={work} />));
    await click("Cijeli rad");
  };
  try {
    // What attaching in an earlier opening left on the device.
    device.set(`${work} ${id}`, file);
    await show();
    await click("Detalji");
    await vi.waitFor(() => expect(reader()?.textContent).toBe(file.name));
    act(() => root.unmount());
    editor.destroy();
    root = createRoot(host);
    await show();
    await click("Detalji");
    await vi.waitFor(() => expect(reader()?.textContent).toBe(file.name));
    await click(t.detachPdf);
    expect(device.size).toBe(0);
  } finally {
    act(() => root.unmount());
    HTMLDialogElement.prototype.showModal = showModal;
    HTMLDialogElement.prototype.close = close;
    host.remove();
    editor.destroy();
  }
});
