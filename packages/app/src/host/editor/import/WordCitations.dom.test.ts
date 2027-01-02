// @vitest-environment jsdom
// ED-POB-34: the import dialog over a real v5 editor and a fake server that keeps the sources of the account.
import axe from "axe-core";
import { Editor } from "@tiptap/core";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { DOCX_CITED_ROUTE, DOCX_FILE_REVIEW_ROUTE } from "@/client/import";
import { createEditorExtensionsV4, createEditorExtensionsV5 } from "@/editor";

const editor = vi.hoisted(() => ({ value: null as unknown }));
vi.mock("../../../../../../src/components/editor/LocalDocument.tsx", () => ({ useLocalEditor: () => editor.value, useLocalIsolatedEditIfAny: () => ({ run: async () => ({ kind: "unchanged", before: { revision: 1 } }) }), useLocalUnconfirmed: () => ({ unconfirmed: false, now: () => false, edits: () => 0 }) }));

import { requestDialog } from "../../../../../../src/components/editor/commands/dialog-request.ts";
import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { ImportHost } from "./ImportHost";
import { ARTICLE, BOOK, CITED_BODY, SHOWN } from "./word-citations.fixture";
import { wordCitationsHr as t } from "./word-citations.messages.hr";

const D = "33333333-3333-4333-8333-333333333333", A = "77777777-7777-4777-8777-777777777777", I = "22222222-2222-4222-8222-222222222222";
const GET = "student.work-source-records.get", PUT = "student.work-source-records.put", CONFIRM = "work.imports.confirm.post";
const PREVIEW = { importId: I, manifestSha256: "a".repeat(64), source: "import", evidenceKind: "imported", fileFormat: "docx", traces: [], rawByteLength: 4, fileName: "rad.docx",
  baseRevision: 1, expiresAt: "2026-11-25T12:00:00.000Z",
  content: { schemaVersion: 2, sources: [], nodes: [{ type: "paragraph", id: "p1", children: [{ type: "text", text: SHOWN, marks: [] }] }] } };
const HELD_ARTICLE = { id: "99999999-9999-4999-8999-999999999999", type: "article", title: "Moj naslov članka", doi: "10.1234/ogled.1" };
const refusal = (status: number) => ({ ok: false, status, code: "unavailable" });

let root: Root, host: HTMLDivElement, live: Editor, held: Record<string, unknown>[], calls: [string, Record<string, any>][];
/** An answer to give instead of the usual one; `undefined` leaves the usual. */
let instead: (id: string, input: Record<string, any>) => unknown;
beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
beforeEach(() => {
  held = []; calls = []; instead = () => undefined;
  live = open(createEditorExtensionsV5());
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); live.destroy(); });

const open = (extensions: ReturnType<typeof createEditorExtensionsV5>) => {
  const made = new Editor({ element: document.createElement("div"), extensions, enableCoreExtensions: V4_CORE_EXTENSIONS, content: "<p>Prije.</p>" });
  editor.value = made;
  return made;
};
const server = async (id: string, input: Record<string, any>) => {
  calls.push([id, input]);
  const other = instead(id, input);
  if (other !== undefined) return other;
  if (id === PUT) {
    const { record } = input.body;
    held = [...held.filter((one) => one.id !== record.id), record];
    return { ok: true, status: 200, body: { id: record.id, record } };
  }
  return ({
    "work.imports.post": { ok: true, status: 201, body: PREVIEW },
    [DOCX_FILE_REVIEW_ROUTE]: { ok: false, status: 404, code: "not_found" },
    [DOCX_CITED_ROUTE]: { ok: true, status: 200, body: CITED_BODY },
    "work.checkpoints.post": { ok: true, status: 200, body: { outcome: "saved", revision: 1 } },
    [GET]: { ok: true, status: 200, body: { sources: held.map((record) => ({ id: record.id, record })) } },
    [CONFIRM]: { ok: true, status: 200, body: { importId: I, eventId: "e-1" } },
  } as Record<string, unknown>)[id];
};
const button = (name: string) => [...document.querySelectorAll("button")].find((b) => b.textContent === name)!;
const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
const press = async (name: string) => { await act(async () => button(name).click()); await settle(); };
const box = (label: string) => [...document.querySelectorAll("label")].find((one) => one.textContent!.includes(label))!.querySelector("input")
  ?? document.getElementById([...document.querySelectorAll("label")].find((one) => one.textContent!.includes(label))!.htmlFor) as HTMLInputElement;
const dialog = () => document.querySelector("dialog")!;
const alert = () => dialog().querySelector('[role="alert"]')!.textContent;
const asked = (id: string) => calls.filter(([one]) => one === id);
const cited = () => { const ids: string[] = []; live.state.doc.descendants((node) => { if (node.type.name === "citation") ids.push(node.attrs.sourceId as string); }); return ids; };
const inWork = () => (live.state.doc.attrs.sources as { id: string }[]).map(({ id }) => id);
async function preview(assignmentId: string | undefined = A) {
  act(() => root.render(h(ImportHost, { documentId: D, assignmentId, api: server as unknown as Parameters<typeof ImportHost>[0]["api"] })));
  act(() => { requestDialog("import"); });
  const input = document.querySelector<HTMLInputElement>("input[type=file]")!;
  Object.defineProperty(input, "files", { value: [new File([new Uint8Array(4)], "rad.docx")], configurable: true });
  await press("Pregledaj uvoz");
  await settle();
}

describe("sources of a Word file in the import", () => {
  it("shows them, writes nothing before the confirmation, and then adds them with their citations", async () => {
    await preview();
    expect(dialog().textContent).toContain(t.found(2, 2));
    expect(dialog().textContent).toContain(t.staysText);
    expect(dialog().textContent!.split(t.added)).toHaveLength(3);
    for (const { title } of [BOOK, ARTICLE]) expect(dialog().textContent).toContain(title);
    expect(asked(PUT)).toEqual([]);
    expect(cited()).toEqual([]);
    const result = await axe.run(dialog(), { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"] }, rules: { "color-contrast": { enabled: false } } });
    expect(result.violations.map(({ id }) => id)).toEqual([]);

    await press("Potvrdi uvoz");
    expect(asked(PUT).map(([, { params, body }]) => [params, body])).toEqual([BOOK, ARTICLE].map((record) => [{ assignmentId: A, sourceId: record.id }, { record }]));
    // The earlier state is kept first, and the import is confirmed only once the sources are on the account.
    expect(calls.map(([id]) => id).slice(-5)).toEqual(["work.checkpoints.post", GET, PUT, PUT, CONFIRM]);
    expect(cited()).toEqual([BOOK.id, ARTICLE.id]);
    expect(inWork()).toEqual([BOOK.id, ARTICLE.id]);
    expect(host.textContent).toContain(t.done(2));
    act(() => { live.commands.undo(); });
    expect([cited(), inWork(), live.getText()]).toEqual([[], [], "Prije."]);
  });

  it("names the look that came with the citations and still does not enter the work", async () => {
    const nodes = CITED_BODY.content.nodes.map((node, at) => at > 0 || !("children" in node) ? node : {
      ...node, align: "center", children: node.children.map((child) => child.type === "text" ? { ...child, marks: ["strike", "imported"] } : child),
    });
    instead = (id) => id === DOCX_CITED_ROUTE ? { ok: true, status: 200, body: { ...CITED_BODY, content: { ...CITED_BODY.content, nodes } } } : undefined;
    await preview();
    expect(dialog().textContent).toMatch(/Oblik koji se ne prenosi, među ostalim precrtano\u00a0\(\d+\), poravnanje\u00a0\(1\)/u);
  });

  it("offers the link to the source with the same DOI and leaves its record as it is", async () => {
    held = [HELD_ARTICLE];
    await preview();
    expect(box("Poveži s postojećim").checked).toBe(true);
    await press("Potvrdi uvoz");
    expect(asked(PUT).map(([, { params }]) => params.sourceId)).toEqual([BOOK.id]);
    expect(held).toContain(HELD_ARTICLE);
    expect(cited()).toEqual([BOOK.id, HELD_ARTICLE.id]);
  });

  it("adds the source as a new one when the student takes the link off", async () => {
    held = [HELD_ARTICLE];
    await preview();
    await act(async () => box("Poveži s postojećim").click());
    await press("Potvrdi uvoz");
    expect(held.map(({ id }) => id)).toEqual([HELD_ARTICLE.id, BOOK.id, ARTICLE.id]);
    expect(held[0]).toBe(HELD_ARTICLE);
    expect(cited()).toEqual([BOOK.id, ARTICLE.id]);
  });

  it("does not write a source again that an earlier import of the file added", async () => {
    const edited = { ...BOOK, title: "Ispravljen naslov" };
    held = [edited, ARTICLE];
    await preview();
    expect(dialog().textContent!.split(t.here)).toHaveLength(3);
    await press("Potvrdi uvoz");
    expect(asked(PUT)).toEqual([]);
    expect((live.state.doc.attrs.sources as { title: string }[])[0]!.title).toBe("Ispravljen naslov");
  });

  it("imports plain text and touches no source when the student does not want them", async () => {
    await preview();
    await act(async () => box(t.carry).click());
    expect(dialog().textContent).toContain(t.plainHint);
    calls.length = 0;
    await press("Potvrdi uvoz");
    expect(calls.map(([id]) => id)).toEqual(["work.checkpoints.post", CONFIRM]);
    expect([cited(), inWork()]).toEqual([[], []]);
    expect(live.getText()).toContain(SHOWN);
  });

  it.each([[401, t.signedOut], [503, t.unavailable]])("keeps the preview and imports nothing when a source is refused with %s, and the next try goes on from there", async (status, message) => {
    await preview();
    let refused = false;
    instead = (id, { params }) => id === PUT && params.sourceId === ARTICLE.id && !refused ? (refused = true, refusal(status)) : undefined;
    await press("Potvrdi uvoz");
    expect(alert()).toBe(message);
    expect(asked(CONFIRM)).toEqual([]);
    expect([live.getText(), inWork()]).toEqual(["Prije.", []]);
    calls.length = 0;
    await press("Potvrdi uvoz");
    expect(asked(PUT).map(([, { params }]) => params.sourceId)).toEqual([ARTICLE.id]);
    expect(cited()).toEqual([BOOK.id, ARTICLE.id]);
  });

  it("says when the account cannot be read, and reads it again before anything is written", async () => {
    instead = (id) => id === GET ? refusal(503) : undefined;
    await preview();
    expect(dialog().textContent).toContain(t.notRead);
    expect(dialog().textContent).not.toContain(t.added);
    await press("Potvrdi uvoz");
    expect(alert()).toBe(t.unavailable);
    expect([asked(PUT), asked(CONFIRM)]).toEqual([[], []]);
    // The account answers now, and holds a source the student has not seen yet: it is offered before anything is added.
    held = [HELD_ARTICLE]; instead = () => undefined;
    await press("Potvrdi uvoz");
    expect(alert()).toBe(t.changed);
    expect([asked(PUT), asked(CONFIRM)]).toEqual([[], []]);
    expect(box("Poveži s postojećim").checked).toBe(true);
    await press("Potvrdi uvoz");
    expect(cited()).toEqual([BOOK.id, HELD_ARTICLE.id]);
  });

  it.each([["an assignment", () => ""], ["a document that takes them", () => { live.destroy(); live = open(createEditorExtensionsV4() as never); return A; }]])(
    "says the citations stay text without %s", async (_name, prepare) => {
      await preview(prepare());
      expect(dialog().textContent).toContain(t.allText);
      expect(dialog().textContent).not.toContain(t.heading);
      await press("Potvrdi uvoz");
      expect([asked(GET), asked(PUT)]).toEqual([[], []]);
      expect(live.getText()).toContain(SHOWN);
    });
});
