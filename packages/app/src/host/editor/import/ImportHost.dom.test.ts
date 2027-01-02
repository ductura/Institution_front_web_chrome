// @vitest-environment jsdom
import axe from "axe-core";
import { Editor } from "@tiptap/core";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { createEditorExtensionsV4 } from "@/editor";
import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";

// ED-20 (NF2-P19): the dialog over a fake api and a fake editor. Invented ids and text.
const editor = vi.hoisted(() => ({ value: null as null | Record<string, unknown> }));
const unsent = vi.hoisted(() => ({ value: false }));
vi.mock("../../../../../../src/components/editor/LocalDocument.tsx", () => ({ useLocalEditor: () => editor.value, useLocalIsolatedEditIfAny: () => ({ run: async () => ({ kind: "unchanged", before: { revision: 1 } }) }), useLocalUnconfirmed: () => ({ unconfirmed: false, now: () => unsent.value, edits: () => 0 }) }));

import { dialogOffered, requestDialog } from "../../../../../../src/components/editor/commands/dialog-request.ts";
import { DOCX_CITED_ROUTE, DOCX_FILE_REVIEW_ROUTE, DOCX_REVIEW_ROUTE } from "../../../../../../src/client/import.ts";
import { ImportHost } from "./ImportHost";
import { readWordComments } from "../comments/word-comments-store";

const D = "33333333-3333-4333-8333-333333333333";
const I = "22222222-2222-4222-8222-222222222222";
const BODY = {
  importId: I, manifestSha256: "a".repeat(64), source: "import", evidenceKind: "imported", fileFormat: "docx",
  content: { schemaVersion: 2, sources: [], nodes: [{ type: "paragraph", id: "p1", children: [{ type: "text", text: "Ogledni uvezeni odlomak.", marks: [] }] }] },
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

// A server without the v5 review.
const NO_ROUTE = { ok: false, status: 404, code: "not_found" };
const LISTS_REVIEW_BODY = {
  ...DOCX_REVIEW_BODY,
  content: { schemaVersion: 5, sources: [], nodes: [
    { type: "paragraph", id: "p1", children: [{ type: "text", text: "Važno", marks: ["underline", "imported"] }, { type: "inlineFormula", tex: "x^2" }] },
    ...[4, 1, 7, 9, 2, 5].map((start, at) => ({ type: "orderedItem", id: `o${at}`, level: at % 2, listStyle: "upperRomanDot", start, children: [{ type: "text", text: "Stavka", marks: ["imported"] }] })),
  ] },
  omitted: [{ omittedKind: "image", count: 1 }],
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
  // Exercise both the selection-based and explicit end-position import paths.
  const snapshot = () => ({
    childCount: 1, firstChild: null, content: { size: 12 },
    resolve: () => ({ depth: 0 }), forEach: () => {},
    eq(other: unknown) { return this === other; },
  });
  const state = { doc: snapshot(), selection: { to: 0 } };
  const chain = {
    command: () => chain,
    focus: () => chain,
    insertContent: (content: unknown) => { inserted.push(content); return chain; },
    insertContentAt: (at: number, content: unknown) => {
      expect(at).toBe(state.doc.content.size);
      return chain.insertContent(content);
    },
    run: () => { state.doc = snapshot(); return true; },
  };
  editor.value = { isDestroyed: false, isEditable: true, state, chain: () => chain };
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); });

const fakeApi = (answers: Record<string, unknown>) =>
  (async (id: string) => ({ "work.checkpoints.post": { ok: true, status: 200, body: { outcome: "saved", revision: 1 } }, [DOCX_FILE_REVIEW_ROUTE]: NO_ROUTE, [DOCX_CITED_ROUTE]: NO_ROUTE, ...answers })[id]) as unknown as NonNullable<Parameters<typeof ImportHost>[0]["api"]>;
function deferredDocxReview() {
  let resolve!: (answer: unknown) => void;
  const pending = new Promise((finish) => { resolve = finish; });
  return {
    api: fakeApi({
      "work.imports.post": { ok: true, status: 201, body: BODY },
      [DOCX_REVIEW_ROUTE]: NO_ROUTE,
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
    expect(dialog.textContent).not.toContain("rekonstrukcija");
    expect(dialog.textContent).toContain("Detaljan pregled DOCX-a trenutačno nije dostupan.");
    expect(dialog.textContent).not.toContain("Izostavljeno ili pojednostavljeno");
    expect(dialog.textContent).toContain("Pregled čeka Vašu potvrdu. Ništa nije dodano u rad.");
    expect(inserted).toEqual([]);
    await act(async () => button("Potvrdi uvoz").click());
    await settle();
    expect(inserted).toEqual([[{ type: "paragraph", content: [{ type: "text", text: "Ogledni uvezeni odlomak." }] }]]);
    expect(document.querySelector("dialog")).toBeNull();
    expect(host.querySelector("[role=status]")?.textContent).toBe("Uvezeno 3 riječi, označeno kao uvezeno.");
  });

  it("keeps the Word comments of an import and says where they are", async () => {
    const comments = [{ block: 0, quote: "Ogledni", text: "Dodaj izvor.", shortened: false }];
    const api = fakeApi({ "work.imports.post": { ok: true, status: 201, body: { ...BODY, comments } }, "work.imports.confirm.post": { ok: true, status: 200, body: { importId: I, eventId: "e-1" } } });
    const sheet = new Editor({
      element: document.createElement("div"), extensions: createEditorExtensionsV4(), enableCoreExtensions: V4_CORE_EXTENSIONS,
      content: { type: "doc", content: [{ type: "paragraph", attrs: { nodeId: D } }] },
    });
    editor.value = sheet as unknown as Record<string, unknown>;
    act(() => root.render(h(ImportHost, { documentId: D, api })));
    act(() => { requestDialog("import"); });
    await choose("rad.docx");
    await act(async () => button("Potvrdi uvoz").click());
    await settle();
    sheet.destroy();
    expect(readWordComments(D)[0]?.comments.map((comment) => comment.text)).toEqual(["Dodaj izvor."]);
    expect(host.querySelector("[role=status]")?.textContent).toContain("u ploči Komentari");
    localStorage.clear();
  });

  it("keeps actual traces visible when the detailed review fails", async () => {
    const traces = [{ traceKind: "comment", count: 2 }, { traceKind: "insertion", count: 3 }];
    const api = fakeApi({
      "work.imports.post": { ok: true, status: 201, body: { ...BODY, traces } },
      [DOCX_REVIEW_ROUTE]: { ok: false, status: 503, code: "unavailable" },
    });
    act(() => root.render(h(ImportHost, { documentId: D, api })));
    act(() => { requestDialog("import"); });
    await choose("rad.docx");
    expect([...host.querySelectorAll("li")].map(item => item.textContent)).toEqual(["Komentari 2", "Praćena umetanja 3"]);
    expect(host.textContent).toContain("Pregled ne navodi njihova mjesta");
    expect(inserted).toEqual([]);
  });

  it("shows DOCX counts accessibly and confirms only the text manifest", async () => {
    const traces = [{ traceKind: "comment", count: 2 }, { traceKind: "deletion", count: 4 }];
    const answers: Record<string, unknown> = {
      "work.imports.post": { ok: true, status: 201, body: { ...BODY, traces } },
      [DOCX_FILE_REVIEW_ROUTE]: NO_ROUTE,
      [DOCX_CITED_ROUTE]: NO_ROUTE,
      [DOCX_REVIEW_ROUTE]: NO_ROUTE,
      "work.imports.preview.post": { ok: true, status: 200, body: { ...DOCX_REVIEW_BODY, traces: [...traces, { traceKind: "insertion", count: 3 }] } },
      "work.checkpoints.post": { ok: true, status: 200, body: { outcome: "saved", revision: 1 } },
      "work.imports.confirm.post": { ok: true, status: 200, body: { importId: I, eventId: "e-1" } },
    };
    const call = vi.fn(async (id: string, _input: unknown) => answers[id]);
    act(() => root.render(h(ImportHost, { documentId: D, api: call as unknown as Parameters<typeof ImportHost>[0]["api"] })));
    act(() => { requestDialog("import"); });
    await choose("rad.docx");

    const dialog = document.querySelector("dialog")!;
    expect([...dialog.querySelectorAll("li")].map((item) => item.textContent)).toEqual([
      "Komentari 2", "Slike i crteži 1", "Praćena brisanja 4", "Praćena umetanja 3", "Naslovi 1", "Fusnote 2", "Tablice 1", "Odlomci 1",
    ]);
    expect(dialog.textContent).toContain("Fusnote i struktura tablica iz detaljnog pregleda još se ne mogu spremiti.");
    // The v4 review reads as before.
    expect(dialog.textContent).not.toContain("Uvozom se još ne sprema");
    expect(call.mock.calls.filter(([id]) => id.startsWith("work.imports.")).map(([id]) => id))
      .toEqual(["work.imports.post", DOCX_FILE_REVIEW_ROUTE, DOCX_CITED_ROUTE, DOCX_REVIEW_ROUTE, "work.imports.preview.post"]);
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
    expect(inserted).toEqual([[{ type: "paragraph", content: [{ type: "text", text: "Ogledni uvezeni odlomak." }] }]]);
  });

  it("shows underline, formulas and lists of the v5 review and says before the confirmation what is not saved", async () => {
    const asked: string[] = [];
    const answers = fakeApi({
      "work.imports.post": { ok: true, status: 201, body: BODY },
      [DOCX_REVIEW_ROUTE]: { ok: true, status: 200, body: LISTS_REVIEW_BODY },
    });
    const api = (async (id: string, input: never) => { asked.push(id); return answers(id as never, input); }) as unknown as typeof answers;
    act(() => root.render(h(ImportHost, { documentId: D, api })));
    act(() => { requestDialog("import"); });
    await choose("rad.docx");
    const dialog = document.querySelector("dialog")!;
    expect([...dialog.querySelectorAll("li")].map((item) => item.textContent)).toEqual([
      "Slike i crteži 1", "Odlomci 1", "Numerirane stavke popisa 6", "Podcrtani dijelovi teksta 1", "Formule 1",
      "Razine popisa 2", "Posebne oznake popisa I.", "Zadani početni brojevi popisa 4, 1, 7, 9, 2 i još 1",
    ]);
    expect(dialog.textContent).toContain("Uvozom se još ne sprema: podcrtavanje, formule, numeriranje, oznake i razine popisa, slike, fusnote, struktura tablica. To u radu dodajte ručno.");
    expect(button("Potvrdi uvoz").disabled).toBe(false);
    expect([...dialog.querySelectorAll("h3")].map((item) => item.textContent)).toEqual([
      "Pregled uvoza", "Tekst koji ulazi u rad", "Izostavljeno ili pojednostavljeno", "Prepoznato u dokumentu",
    ]);
    expect(dialog.querySelector("[role=region][aria-labelledby=uvoz-tekst]")?.textContent).toBe("Ogledni uvezeni odlomak.");
    expect(asked).not.toContain("work.imports.preview.post");
    expect(inserted).toEqual([]);
  });

  it.each([
    ["one row for every kind of formatting and a row of its own for characters of a symbol font", [{ kind: "color", count: 2 }, { kind: "laterKind", count: 1 }, { kind: "strikethrough", count: 1 }, { kind: "symbol", count: 3 }],
      ["Slike i crteži 1", "Znakovi iz fonta sa simbolima koji se ne prenose ispravno 3", "Oblik koji se ne prenosi, među ostalim precrtano\u00a0(1), boja teksta\u00a0(2), drugo oblikovanje\u00a0(1)"]],
    ["hidden text on its own, not as other formatting", [{ kind: "hiddenText", count: 2 }], ["Slike i crteži 1", "Tekst koji se u Wordu ne prikazuje, a u radu postaje vidljiv 2"]],
    ["no such row when no formatting is left out", [], ["Slike i crteži 1"]],
    ["no such row from a server that does not say", undefined, ["Slike i crteži 1"]],
  ])("lists what is left out: %s", async (_name, formattingOmitted, rows) => {
    act(() => root.render(h(ImportHost, { documentId: D, api: fakeApi({
      "work.imports.post": { ok: true, status: 201, body: BODY },
      [DOCX_REVIEW_ROUTE]: { ok: true, status: 200, body: { ...LISTS_REVIEW_BODY, ...(formattingOmitted && { formattingOmitted }) } },
    }) })));
    act(() => { requestDialog("import"); });
    await choose("rad.docx");
    const list = [...document.querySelectorAll("dialog h3")].find((h3) => h3.textContent === "Izostavljeno ili pojednostavljeno")!.nextElementSibling!;
    expect([...list.querySelectorAll("li")].map((li) => li.textContent)).toEqual(rows);
  });

  it.each([
    ["link", "Oblik koji se ne prenosi, među ostalim odredište poveznice\u00a0(1)"],
    ["hiddenText", "Tekst koji se u Wordu ne prikazuje, a u radu postaje vidljiv 1"],
  ])("shows formatting left out of a file with no omitted element: %s", async (kind, row) => {
    act(() => root.render(h(ImportHost, { documentId: D, api: fakeApi({
      "work.imports.post": { ok: true, status: 201, body: BODY },
      [DOCX_REVIEW_ROUTE]: { ok: true, status: 200, body: { ...LISTS_REVIEW_BODY, omitted: [], formattingOmitted: [{ kind, count: 1 }] } },
    }) })));
    act(() => { requestDialog("import"); });
    await choose("rad.docx");
    expect(document.querySelector("dialog")!.textContent).toContain(row);
    expect(document.querySelector("dialog")!.textContent).not.toContain("DOCX pregled ne navodi izostavljene elemente.");
  });

  it("names the possible losses while there is no review to read them from", async () => {
    const api = fakeApi({ "work.imports.post": { ok: true, status: 201, body: BODY }, [DOCX_REVIEW_ROUTE]: { ok: false, status: 503, code: "unavailable" } });
    act(() => root.render(h(ImportHost, { documentId: D, api })));
    act(() => { requestDialog("import"); });
    await choose("rad.docx");
    expect(document.querySelector("dialog")!.textContent).toContain("Podcrtavanje, formule, numeriranje i razine popisa, slike, fusnote i struktura tablica uvozom se još ne spremaju.");
    expect(document.querySelector("dialog")!.textContent).toContain("Detaljan pregled DOCX-a trenutačno nije dostupan.");
    expect(document.querySelector("dialog")!.textContent).not.toContain("Učitavam detaljan pregled");
  });

  it("handles absent DOCX groups without showing zero counts", async () => {
    const api = fakeApi({
      "work.imports.post": { ok: true, status: 201, body: BODY },
      [DOCX_REVIEW_ROUTE]: NO_ROUTE,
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
    expect(document.querySelector("dialog")?.textContent).toContain("Ogledni uvezeni odlomak.");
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
    expect(document.querySelector("dialog")?.textContent).not.toContain("Fusnote 2");
    expect(document.querySelector("dialog")?.textContent).toContain("Učitavam detaljan pregled DOCX-a…");
    expect(document.querySelector("dialog")?.textContent).not.toContain("nije dostupan");
    await review.finish();
    expect(document.querySelector("dialog")?.textContent).not.toContain("Učitavam detaljan pregled");
    expect(document.querySelector("dialog")?.textContent).toContain("Fusnote 2");
    expect(button("Potvrdi uvoz")?.disabled).toBe(false);
    expect(inserted).toEqual([]);
  });

  it("keeps a review that arrives during a confirmation the server then refuses", async () => {
    let refuse!: (answer: unknown) => void;
    const review = deferredDocxReview();
    const api = ((id: string, input: never) => id === "work.imports.confirm.post"
      ? new Promise((resolve) => { refuse = resolve; }) : review.api(id as never, input)) as unknown as typeof review.api;
    act(() => root.render(h(ImportHost, { documentId: D, api })));
    act(() => { requestDialog("import"); });
    await choose("rad.docx");
    await act(async () => button("Potvrdi uvoz").click());
    await settle();
    await review.finish();
    await act(async () => { refuse({ ok: false, status: 503, code: "unavailable" }); });
    await settle();
    expect(button("Potvrdi uvoz").disabled).toBe(false);
    expect(document.querySelector("dialog")?.textContent).toContain("Fusnote 2");
    expect(document.querySelector("dialog")?.textContent).not.toContain("Učitavam detaljan pregled");
    expect(inserted).toEqual([]);
  });

  it("previews PDF without requesting DOCX details", async () => {
    const call = vi.fn(async (id: string) => id === "work.imports.post"
      ? { ok: true, status: 201, body: { ...BODY, fileFormat: "pdf", fileName: "rad.pdf" } }
      : id === "work.checkpoints.post" ? { ok: true, status: 200, body: { outcome: "saved", revision: 1 } }
      : id === "work.imports.confirm.post" ? { ok: true, status: 200, body: { importId: I, eventId: "e-1" } } : undefined);
    act(() => root.render(h(ImportHost, { documentId: D, api: call as unknown as Parameters<typeof ImportHost>[0]["api"] })));
    act(() => { requestDialog("import"); });
    await choose("rad.pdf");
    expect(document.querySelector("dialog")?.textContent).toContain("rad.pdf, 3 riječi");
    expect(document.querySelector("[data-import-preview]")?.textContent).toContain("rekonstrukcija");
    expect(document.querySelector("dialog")?.textContent).not.toContain("Prepoznato u dokumentu");
    expect(call.mock.calls.filter(([id]) => id.startsWith("work.imports.")).map(([id]) => id)).toEqual(["work.imports.post"]);
    expect(inserted).toEqual([]);
    expect(document.querySelector("[data-import-preview]")?.textContent).toContain("naslovi i odlomci rekonstruirani");
    await act(async () => button("Potvrdi uvoz").click());
    await settle();
    expect(host.querySelector("[role=status]")?.textContent).toBe("Uvezeno 3 riječi, označeno kao uvezeno. Naslovi i odlomci rekonstruirani su iz PDF-a.");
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
    { cell_type: "markdown", source: "# Ogledno" },
    { cell_type: "code", source: "print(1)", outputs: [{ output_type: "stream", name: "stdout", text: "1\n" }, { output_type: "display_data", data: { "text/html": "<b>1</b>" } }] },
  ] });
  async function chooseNotebook(text: string) {
    const input = document.querySelector<HTMLInputElement>("input[type=file]")!;
    const file = new File([text], "izmisljeno.ipynb");
    Object.defineProperty(input, "files", { value: [file], configurable: true });
    await act(async () => button("Pregledaj uvoz").click());
    await settle();
  }

  it("reads a notebook in the browser without sending it, previews it and inserts only after Potvrdi uvoz", async () => {
    const calls: { id: string; body?: unknown }[] = [];
    const api = (async (id: string, input: { body?: unknown }) => {
      if (!id.startsWith("cloud-imports.")) calls.push({ id, body: input.body });
      return { ok: true, status: 200, body: { outcome: "saved", revision: 1 } };
    }) as unknown as NonNullable<Parameters<typeof ImportHost>[0]["api"]>;
    (editor.value as Record<string, unknown>).schema = { nodes: { codeBlock: {} }, marks: { imported: {} } };
    act(() => root.render(h(ImportHost, { documentId: D, api })));
    act(() => { requestDialog("import"); });
    await chooseNotebook(NOTEBOOK);
    const dialog = document.querySelector("dialog")!;
    expect(dialog.textContent).toContain("Odbačeno izlaza (HTML, JavaScript, slike i ostalo): 1.");
    expect(dialog.textContent).not.toContain("<b>");
    expect(inserted).toEqual([]);
    await act(async () => button("Potvrdi uvoz").click());
    // Only the name of the state before it goes out (R-139), nothing of the notebook.
    expect(calls).toEqual([{ id: "work.checkpoints.post", body: { name: "Prije uvoza", expectedRevision: 1 } }]);
    expect(inserted).toHaveLength(1);
    expect(JSON.stringify(inserted[0])).toContain('"imported"');
    expect(host.querySelector("[role=status]")?.textContent).toBe("Uvezeno blokova: 3, označeno kao uvezeno. Odbačeno izlaza: 1.");
  });

  describe("the state before the import (R-139)", () => {
    const CONFIRMED = { ok: true, status: 200, body: { importId: I, eventId: "e-1" } };
    async function preview(answers: Record<string, unknown>) {
      const calls: string[] = [];
      const answer = fakeApi({ "work.imports.post": { ok: true, status: 201, body: BODY }, "work.imports.confirm.post": CONFIRMED, ...answers }) as unknown as (id: string) => Promise<unknown>;
      const api = ((id: string) => { calls.push(id); return answer(id); }) as unknown as NonNullable<Parameters<typeof ImportHost>[0]["api"]>;
      act(() => root.render(h(ImportHost, { documentId: D, api })));
      act(() => { requestDialog("import"); });
      await choose("rad.docx");
      calls.length = 0;
      return calls;
    }
    afterEach(() => { unsent.value = false; });

    it("is named only once everything written is on the server, and the text comes after it", async () => {
      const calls = await preview({});
      unsent.value = true;
      await act(async () => button("Potvrdi uvoz").click());
      await act(async () => { await new Promise((resolve) => setTimeout(resolve, 250)); });
      expect(calls).toEqual([]);
      expect(inserted).toEqual([]);
      unsent.value = false;
      await act(async () => { await new Promise((resolve) => setTimeout(resolve, 150)); });
      expect(calls).toEqual(["work.checkpoints.post", "work.imports.confirm.post"]);
      expect(inserted).toHaveLength(1);
    });

    it.each(["saved", "already_saved"])("does not confirm an import against a later %s revision", async outcome => {
      const calls = await preview({ "work.checkpoints.post": { ok: true, status: 200, body: { outcome, revision: 2 } } });
      await act(async () => button("Potvrdi uvoz").click());
      await settle();
      expect(calls).toEqual(["work.checkpoints.post"]);
      expect(inserted).toEqual([]);
      expect(document.querySelector("dialog [role=alert]")?.textContent).toContain("Rad se promijenio");
      expect(button("Potvrdi uvoz").disabled).toBe(false);
    });

    it("stops the import when the server refuses it, and the student can try again", async () => {
      const calls = await preview({ "work.checkpoints.post": { ok: false, status: 503 } });
      await act(async () => button("Potvrdi uvoz").click());
      await settle();
      expect(calls).toEqual(["work.checkpoints.post"]);
      expect(inserted).toEqual([]);
      expect(document.querySelector("#uvoz-greska")?.textContent).toBe("Nismo uspjeli sačuvati stanje prije uvoza, pa tekst nije uvezen. Pokušajte ponovno.");
      expect(button("Potvrdi uvoz").disabled).toBe(false);
    });

    it("preserves an undo while the server confirms the import", async () => {
      const sheet = new Editor({
        element: document.createElement("div"), extensions: createEditorExtensionsV4(), enableCoreExtensions: V4_CORE_EXTENSIONS,
        content: { type: "doc", content: [{ type: "paragraph", attrs: { nodeId: D } }] },
      });
      editor.value = sheet as unknown as Record<string, unknown>;
      try {
        sheet.commands.insertContent("Moja izmjena.");
        expect(sheet.state.doc.textContent).toBe("Moja izmjena.");
        let release!: (value: unknown) => void;
        const pending = new Promise((resolve) => { release = resolve; });
        const calls = await preview({ "work.imports.confirm.post": pending });
        await act(async () => button("Potvrdi uvoz").click());
        await settle();
        expect(calls.at(-1)).toBe("work.imports.confirm.post");
        expect(sheet.commands.undo()).toBe(true);
        const changed = sheet.state.doc;
        expect(changed.textContent).toBe("");
        await act(async () => release(CONFIRMED));
        await settle();
        expect(sheet.state.doc.textContent).toBe("");
        expect(sheet.state.doc).toBe(changed);
        expect(document.body.textContent).toContain("Poslužitelj je potvrdio uvoz, ali tekst nije umetnut");
      } finally {
        sheet.destroy();
      }
    });

    it("gives the import up when the student closes the dialog meanwhile", async () => {
      let answer!: (value: unknown) => void;
      const calls = await preview({ "work.checkpoints.post": new Promise((resolve) => { answer = resolve; }) });
      await act(async () => button("Potvrdi uvoz").click());
      await act(async () => button("Odustani").click());
      await act(async () => answer({ ok: true, status: 200, body: { outcome: "saved", revision: 1 } }));
      expect(calls).toEqual(["work.checkpoints.post"]);
      expect(inserted).toEqual([]);
    });

    it.each(["work.checkpoints.post", "work.imports.confirm.post"])("stops when editing ends during %s", async (step) => {
      let release!: (response: unknown) => void;
      const calls = await preview({ [step]: new Promise(resolve => { release = resolve; }) });
      await act(async () => button("Potvrdi uvoz").click());
      expect(calls.at(-1)).toBe(step);
      const event = vi.fn();
      document.addEventListener("ductura:import-confirmed", event);
      try {
        editor.value!.isEditable = false;
        await act(async () => release(step === "work.checkpoints.post"
          ? { ok: true, status: 200, body: { outcome: "saved", revision: 1 } } : CONFIRMED));
        expect(calls.at(-1)).toBe(step);
        expect(inserted).toEqual([]);
        expect(event).not.toHaveBeenCalled();
        expect(host.textContent).not.toContain("Uvezeno 3 riječi");
      } finally {
        document.removeEventListener("ductura:import-confirmed", event);
      }
    });

    it("keeps the preview without a success notice when insertion returns false", async () => {
      const calls = await preview({});
      const run = vi.fn(() => false);
      const chain = { command: () => chain, focus: () => chain, insertContent: () => chain, insertContentAt: () => chain, run };
      editor.value!.chain = () => chain;
      await act(async () => button("Potvrdi uvoz").click());
      expect(run).toHaveBeenCalledOnce();
      expect(calls.at(-1)).toBe("work.imports.confirm.post");
      expect(host.textContent).not.toContain("Uvezeno 3 riječi");
      expect(document.querySelector("dialog [role=alert]")?.textContent).toContain("nije umetnut");
    });

    it("imports once when the button is pressed twice", async () => {
      const calls = await preview({});
      const confirm = button("Potvrdi uvoz");
      await act(async () => { confirm.click(); confirm.click(); });
      await settle();
      expect(calls).toEqual(["work.checkpoints.post", "work.imports.confirm.post"]);
      expect(inserted).toHaveLength(1);
    });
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
    await chooseNotebook(JSON.stringify({ cells: [{ cell_type: "markdown", source: "Ogledno" }] }));
    await act(async () => button("Potvrdi uvoz").click());
    expect(inserted).toEqual([]);
    expect(document.querySelector("[role=alert]")?.textContent).toContain("ne podržava");
    expect(button("Potvrdi uvoz")).toBeDefined();
  });
});
