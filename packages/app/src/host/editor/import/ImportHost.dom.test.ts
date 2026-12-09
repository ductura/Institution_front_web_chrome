// @vitest-environment jsdom
import axe from "axe-core";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// ED-20 (NF2-P19): the dialog over a fake api and a fake editor. Invented ids and text.
const editor = vi.hoisted(() => ({ value: null as null | Record<string, unknown> }));
vi.mock("../../../../../../src/components/editor/LocalDocument.tsx", () => ({ useLocalEditor: () => editor.value }));

import { dialogOffered, requestDialog } from "../../../../../../src/components/editor/commands/dialog-request.ts";
import { ImportHost } from "./ImportHost";

const D = "33333333-3333-4333-8333-333333333333";
const I = "22222222-2222-4222-8222-222222222222";
const BODY = {
  importId: I, manifestSha256: "a".repeat(64), source: "import", evidenceKind: "imported", fileFormat: "docx",
  content: { schemaVersion: 2, sources: [], nodes: [{ type: "paragraph", id: "p1", children: [{ type: "text", text: "Izmišljeni uvezeni odlomak.", marks: [] }] }] },
  traces: [], rawByteLength: 10, fileName: "rad.docx", baseRevision: 1, expiresAt: "2026-11-25T12:00:00.000Z",
};

const DOCX_REVIEW_BODY = {
  importId: "44444444-4444-4444-8444-444444444444",
  manifestSha256: "b".repeat(64),
  source: "import", evidenceKind: "imported", fileFormat: "docx", rawByteLength: 4, fileName: "rad.docx", traces: [],
  content: { schemaVersion: 4, sources: [], nodes: [
    { type: "heading", id: "h1", level: 2, children: [{ type: "text", text: "Uvod", marks: ["imported"] }] },
    { type: "paragraph", id: "p1", children: [
      { type: "text", text: "Tekst", marks: ["imported"] },
      { type: "footnote", text: "Prva fusnota" }, { type: "footnote", text: "Druga fusnota" },
    ] },
    { type: "table", id: "t1", rows: [["Ćelija"]], header: false, stripes: false, landscape: false },
  ] },
  omitted: [{ omittedKind: "comment", count: 2 }, { omittedKind: "image", count: 1 }],
};

let root: Root;
let host: HTMLDivElement;
let inserted: unknown[];
beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
beforeEach(() => {
  inserted = [];
  const chain = { command: () => chain, focus: () => chain, insertContent: (content: unknown) => { inserted.push(content); return chain; }, run: () => true };
  editor.value = { isDestroyed: false, isEditable: true, chain: () => chain };
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); });

const fakeApi = (answers: Record<string, unknown>) =>
  (async (id: string) => answers[id]) as unknown as NonNullable<Parameters<typeof ImportHost>[0]["api"]>;
function deferredDocxReview() {
  let resolve!: (answer: unknown) => void;
  const pending = new Promise((finish) => { resolve = finish; });
  return {
    api: fakeApi({
      "work.imports.post": { ok: true, status: 201, body: BODY },
      "work.imports.preview.post": pending,
      "work.imports.confirm.post": { ok: true, status: 200, body: { importId: I, eventId: "e-1" } },
    }),
    finish: () => act(async () => { resolve({ ok: true, status: 200, body: DOCX_REVIEW_BODY }); }),
  };
}
const button = (name: string) => [...document.querySelectorAll("button")].find((b) => b.textContent === name)!;
const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
async function choose(name: string, size = 4) {
  const input = document.querySelector<HTMLInputElement>("input[type=file]")!;
  Object.defineProperty(input, "files", { value: [new File([new Uint8Array(size)], name)], configurable: true });
  await act(async () => button("Pregledaj uvoz").click());
  await settle();
}

describe("ImportHost", () => {
  it("draws nothing without a document or while the work cannot be edited", () => {
    act(() => root.render(h(ImportHost, { documentId: "" })));
    expect(host.innerHTML).toBe("");
    editor.value = { isDestroyed: false, isEditable: false, chain: () => null };
    act(() => root.render(h(ImportHost, { documentId: D })));
    expect(host.innerHTML).toBe("");
    // ED-60: nor does the view menu offer it; a request is not taken.
    expect(dialogOffered("import")).toBe(false);
    expect(requestDialog("import")).toBe(false);
  });

  it("opens from the view menu's request, with no button of its own under the shell (ED-60)", () => {
    act(() => root.render(h(ImportHost, { documentId: D })));
    expect(host.querySelector("button")).toBeNull();
    expect(dialogOffered("import")).toBe(true);
    let taken = false;
    act(() => { taken = requestDialog("import"); });
    expect(taken).toBe(true);
    expect(document.querySelector("dialog")).not.toBeNull();
  });

  it("previews, adds nothing before Potvrdi uvoz, then puts the text at the end", async () => {
    const api = fakeApi({ "work.imports.post": { ok: true, status: 201, body: BODY }, "work.imports.confirm.post": { ok: true, status: 200, body: { importId: I, eventId: "e-1" } } });
    act(() => root.render(h(ImportHost, { documentId: D, api })));
    act(() => { requestDialog("import"); });
    expect(document.querySelector("dialog")?.textContent).toContain("Datoteka (.docx ili .pdf, do 2 MB)");
    await choose("rad.docx");
    const dialog = document.querySelector("dialog")!;
    expect(dialog.textContent).toContain("rad.docx, 3 riječi");
    expect(dialog.textContent).toContain("Detaljan pregled DOCX-a trenutačno nije dostupan.");
    expect(dialog.textContent).not.toContain("Izostavljeno ili preneseno");
    expect(dialog.textContent).toContain("Pregled čeka Vašu potvrdu. Ništa nije dodano u rad.");
    expect(inserted).toEqual([]);
    await act(async () => button("Potvrdi uvoz").click());
    await settle();
    expect(inserted).toEqual([[{ type: "paragraph", content: [{ type: "text", text: "Izmišljeni uvezeni odlomak." }] }]]);
    expect(document.querySelector("dialog")).toBeNull();
    expect(host.querySelector("[role=status]")?.textContent).toBe("Uvezeno 3 riječi, označeno kao uvezeno.");
  });

  it("shows DOCX counts accessibly and confirms only the text manifest", async () => {
    const answers: Record<string, unknown> = {
      "work.imports.post": { ok: true, status: 201, body: BODY },
      "work.imports.preview.post": { ok: true, status: 200, body: DOCX_REVIEW_BODY },
      "work.imports.confirm.post": { ok: true, status: 200, body: { importId: I, eventId: "e-1" } },
    };
    const call = vi.fn(async (id: string, _input: unknown) => answers[id]);
    act(() => root.render(h(ImportHost, { documentId: D, api: call as unknown as Parameters<typeof ImportHost>[0]["api"] })));
    act(() => { requestDialog("import"); });
    await choose("rad.docx");

    const dialog = document.querySelector("dialog")!;
    expect([...dialog.querySelectorAll("li")].map((item) => item.textContent)).toEqual([
      "Naslovi: 1", "Fusnote: 2", "Tablice: 1", "Odlomci: 1", "Komentari: 2", "Slike i crteži: 1",
    ]);
    expect(dialog.textContent).toContain("Fusnote i struktura tablica iz detaljnog pregleda još se ne mogu spremiti.");
    expect(call.mock.calls.filter(([id]) => id.startsWith("work.imports.")).map(([id]) => id))
      .toEqual(["work.imports.post", "work.imports.preview.post"]);
    expect(inserted).toEqual([]);

    const result = await axe.run(dialog, {
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] },
      rules: { "color-contrast": { enabled: false } }, // jsdom has no layout.
    });
    expect(result.violations.map(({ id, nodes }) => ({ id, targets: nodes.map((node) => node.target) }))).toEqual([]);

    await act(async () => button("Potvrdi uvoz").click());
    expect(call).toHaveBeenLastCalledWith("work.imports.confirm.post", {
      params: { documentId: D, importId: I }, query: undefined, body: { importId: I, manifestSha256: BODY.manifestSha256 },
    });
    expect(inserted).toEqual([[{ type: "paragraph", content: [{ type: "text", text: "Izmišljeni uvezeni odlomak." }] }]]);
  });

  it("handles absent DOCX groups without showing zero counts", async () => {
    const api = fakeApi({
      "work.imports.post": { ok: true, status: 201, body: BODY },
      "work.imports.preview.post": { ok: true, status: 200, body: {
        ...DOCX_REVIEW_BODY, omitted: [], content: { ...DOCX_REVIEW_BODY.content, nodes: [] },
      } },
    });
    act(() => root.render(h(ImportHost, { documentId: D, api })));
    act(() => { requestDialog("import"); });
    await choose("rad.docx");
    const dialog = document.querySelector("dialog")!;
    expect(dialog.textContent).toContain("U detaljnom pregledu nema elemenata za prikaz.");
    expect(dialog.textContent).toContain("DOCX pregled ne navodi izostavljene elemente.");
    expect(dialog.querySelector("li")).toBeNull();
    expect(inserted).toEqual([]);
  });

  it("can confirm the text while the rich DOCX request is pending", async () => {
    const review = deferredDocxReview();
    act(() => root.render(h(ImportHost, { documentId: D, api: review.api })));
    act(() => { requestDialog("import"); });
    await choose("rad.docx");
    expect(document.querySelector("dialog")?.textContent).toContain("Izmišljeni uvezeni odlomak.");
    expect(button("Potvrdi uvoz")?.disabled).toBe(false);
    await act(async () => button("Potvrdi uvoz").click());
    expect(inserted).toHaveLength(1);
    await review.finish();
    expect(document.querySelector("dialog")).toBeNull();
    expect(inserted).toHaveLength(1);
  });

  it("adds a late rich DOCX result only to the same open preview", async () => {
    const review = deferredDocxReview();
    act(() => root.render(h(ImportHost, { documentId: D, api: review.api })));
    act(() => { requestDialog("import"); });
    await choose("rad.docx");
    expect(document.querySelector("dialog")?.textContent).not.toContain("Fusnote: 2");
    await review.finish();
    expect(document.querySelector("dialog")?.textContent).toContain("Fusnote: 2");
    expect(button("Potvrdi uvoz")?.disabled).toBe(false);
    expect(inserted).toEqual([]);
  });

  it("previews PDF without requesting DOCX details", async () => {
    const call = vi.fn(async (id: string) => id === "work.imports.post"
      ? { ok: true, status: 201, body: { ...BODY, fileFormat: "pdf", fileName: "rad.pdf" } } : undefined);
    act(() => root.render(h(ImportHost, { documentId: D, api: call as unknown as Parameters<typeof ImportHost>[0]["api"] })));
    act(() => { requestDialog("import"); });
    await choose("rad.pdf");
    expect(document.querySelector("dialog")?.textContent).toContain("rad.pdf, 3 riječi");
    expect(document.querySelector("dialog")?.textContent).not.toContain("DOCX pregled");
    expect(call.mock.calls.filter(([id]) => id.startsWith("work.imports.")).map(([id]) => id)).toEqual(["work.imports.post"]);
    expect(inserted).toEqual([]);
  });

  it("refuses a wrong format or a file over 2 MB without a call, and says when import is not allowed", async () => {
    let calls = 0;
    // The cloud section only reads which providers are on; that is no import call.
    const api = (async (id: string) => { if (!id.startsWith("cloud-imports.")) calls += 1; return { ok: false, status: 403, code: "import_not_allowed" }; }) as unknown as NonNullable<Parameters<typeof ImportHost>[0]["api"]>;
    act(() => root.render(h(ImportHost, { documentId: D, api })));
    act(() => { requestDialog("import"); });
    await choose("rad.odt");
    expect(document.querySelector("[role=alert]")?.textContent).toBe("Podržani su samo .docx i .pdf.");
    await choose("rad.pdf", 2 * 1024 * 1024 + 1);
    expect(document.querySelector("[role=alert]")?.textContent).toBe("Datoteka je veća od 2 MB. Odaberite manju ili zalijepite tekst.");
    expect(calls).toBe(0);
    await choose("rad.pdf");
    expect(document.querySelector("[role=alert]")?.textContent).toBe("Uvoz za ovaj rad nije dopušten.");
    expect(inserted).toEqual([]);
  });

  it("starts over when the work changed since the preview", async () => {
    const api = fakeApi({ "work.imports.post": { ok: true, status: 201, body: BODY }, "work.imports.confirm.post": { ok: false, status: 409, code: "import_revision_changed" } });
    act(() => root.render(h(ImportHost, { documentId: D, api })));
    act(() => { requestDialog("import"); });
    await choose("rad.docx");
    await act(async () => button("Potvrdi uvoz").click());
    await settle();
    expect(document.querySelector("[role=alert]")?.textContent).toBe("Rad se u međuvremenu promijenio. Odaberite datoteku ponovno.");
    expect(document.querySelector("input[type=file]")).not.toBeNull();
    expect(inserted).toEqual([]);
  });

  const NOTEBOOK = JSON.stringify({ metadata: { kernelspec: { language: "python" } }, cells: [
    { cell_type: "markdown", source: "# Izmišljeno" },
    { cell_type: "code", source: "print(1)", outputs: [{ output_type: "stream", name: "stdout", text: "1\n" }, { output_type: "display_data", data: { "text/html": "<b>1</b>" } }] },
  ] });
  async function chooseNotebook(text: string) {
    const input = document.querySelector<HTMLInputElement>("input[type=file]")!;
    const file = new File([text], "izmisljeno.ipynb");
    Object.defineProperty(input, "files", { value: [file], configurable: true });
    await act(async () => button("Pregledaj uvoz").click());
    await settle();
  }

  it("reads a notebook in the browser without any call, previews it and inserts only after Potvrdi uvoz", async () => {
    let calls = 0;
    const api = (async (id: string) => { if (!id.startsWith("cloud-imports.")) calls += 1; return {}; }) as unknown as NonNullable<Parameters<typeof ImportHost>[0]["api"]>;
    (editor.value as Record<string, unknown>).schema = { nodes: { codeBlock: {} }, marks: { imported: {} } };
    act(() => root.render(h(ImportHost, { documentId: D, api })));
    act(() => { requestDialog("import"); });
    await chooseNotebook(NOTEBOOK);
    const dialog = document.querySelector("dialog")!;
    expect(dialog.textContent).toContain("Odbačeno izlaza (HTML, JavaScript, slike i ostalo): 1.");
    expect(dialog.textContent).not.toContain("<b>");
    expect(inserted).toEqual([]);
    await act(async () => button("Potvrdi uvoz").click());
    expect(calls).toBe(0);
    expect(inserted).toHaveLength(1);
    expect(JSON.stringify(inserted[0])).toContain('"imported"');
    expect(host.querySelector("[role=status]")?.textContent).toBe("Uvezeno blokova: 3, označeno kao uvezeno. Odbačeno izlaza: 1.");
  });

  it("refuses a broken notebook with a message, and inserts nothing when the editor has no code blocks", async () => {
    act(() => root.render(h(ImportHost, { documentId: D })));
    act(() => { requestDialog("import"); });
    await chooseNotebook("{ nije json");
    expect(document.querySelector("[role=alert]")?.textContent).toBe("Bilježnicu nije moguće pročitati. Provjerite je li ispravna.");
    await chooseNotebook(NOTEBOOK);
    await act(async () => button("Potvrdi uvoz").click());
    expect(document.querySelector("[role=alert]")?.textContent).toContain("ne podržava uvezeni kôd");
    expect(inserted).toEqual([]);
  });

  it("keeps the preview and inserts nothing for a markdown-only notebook when the editor lacks the imported mark", async () => {
    (editor.value as Record<string, unknown>).schema = { nodes: {}, marks: {} };
    act(() => root.render(h(ImportHost, { documentId: D })));
    act(() => { requestDialog("import"); });
    await chooseNotebook(JSON.stringify({ cells: [{ cell_type: "markdown", source: "Izmišljeno" }] }));
    await act(async () => button("Potvrdi uvoz").click());
    expect(inserted).toEqual([]);
    expect(document.querySelector("[role=alert]")?.textContent).toContain("ne podržava");
    expect(button("Potvrdi uvoz")).toBeDefined();
  });
});
