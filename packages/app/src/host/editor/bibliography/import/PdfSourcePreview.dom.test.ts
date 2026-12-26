// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { createEditorExtensionsV2 } from "@/editor";
import { literatureIoHr as t } from "./messages.hr";

let current: Editor | null = null;
const { openPdf, lookup } = vi.hoisted(() => ({ openPdf: vi.fn(), lookup: vi.fn() }));
vi.mock("@/components/editor/sources/proofs/pdf-pages", () => ({ openPdf }));
vi.mock("@/components/editor/sources/quick-source/server-lookup", () => ({ createSourceLookup: () => lookup, createSourceSearch: () => lookup }));
vi.mock("@/components/editor/LocalDocument", () => ({ useLocalEditor: () => current, useLocalSignedOut: () => false }));
const { LiteratureList } = await import("../../sources-mention/LiteratureList");
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("previews the latest PDF locally and prefills only the chosen DOI without automatic lookup or editing", async () => {
  const editor = new Editor({ extensions: createEditorExtensionsV2(), content: { type: "doc", attrs: { sources: [] },
    content: [{ type: "paragraph", attrs: { nodeId: crypto.randomUUID() } }] } });
  current = editor;
  const doc = editor.state.doc;
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const { showModal, close } = HTMLDialogElement.prototype;
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute("open"); };
  const bytes = new TextEncoder().encode("%PDF-1.6").buffer;
  const file = { type: "application/pdf", size: bytes.byteLength, name: "test.pdf", arrayBuffer: async () => bytes };
  let finish!: (buffer: ArrayBuffer) => void;
  const slow = new Promise<ArrayBuffer>((resolve) => { finish = resolve; });
  const pdf = { title: async () => "Primjer", text: async () => [{ str: "10.1234/prvi 10.1234/ogled" }], close: vi.fn() };
  openPdf.mockResolvedValueOnce(pdf).mockResolvedValueOnce({ ...pdf, title: async () => "Zastarjeli naslov" });
  try {
    await act(async () => root.render(createElement(LiteratureList)));
    const input = host.querySelector<HTMLInputElement>("input[accept*='pdf']")!;
    Object.defineProperty(input, "files", { value: [{ ...file, arrayBuffer: () => slow }] });
    await act(async () => { input.dispatchEvent(new Event("change", { bubbles: true })); });
    const details = input.closest("details")!;
    await act(async () => {
      const drop = new Event("drop", { bubbles: true, cancelable: true });
      Object.defineProperty(drop, "dataTransfer", { value: { files: [file] } });
      details.dispatchEvent(drop);
    });
    await act(async () => { finish(bytes); });
    expect(pdf.close).toHaveBeenCalledTimes(2);
    expect(details.textContent).toContain("Primjer");
    expect(details.textContent).not.toContain("Zastarjeli naslov");
    expect(details.textContent).toContain("10.1234/ogled");
    expect(lookup).not.toHaveBeenCalled();
    const buttons = [...details.querySelectorAll("button")].filter((item) => item.textContent === t.pdfUseDoi);
    expect(buttons.map((button) => button.getAttribute("aria-label"))).toEqual([
      `${t.pdfUseDoi} 10.1234/prvi`, `${t.pdfUseDoi} 10.1234/ogled`,
    ]);
    await act(async () => { buttons[1]!.click(); });
    expect(host.querySelector<HTMLInputElement>("dialog[open] input")?.value).toBe("10.1234/ogled");
    expect(lookup).not.toHaveBeenCalled();
    expect(editor.state.doc).toBe(doc);
  } finally {
    act(() => root.unmount());
    HTMLDialogElement.prototype.showModal = showModal;
    HTMLDialogElement.prototype.close = close;
    host.remove();
    editor.destroy();
    current = null;
  }
});
