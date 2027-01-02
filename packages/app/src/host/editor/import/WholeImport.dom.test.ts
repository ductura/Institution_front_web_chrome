// @vitest-environment jsdom
// ED-POB-62: the import dialog with a server that prepares the whole Word file, over a real v5 editor.
import axe from "axe-core";
import { Editor } from "@tiptap/core";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { DOCX_FILE_REVIEW_ROUTE, DOCX_FILE_ROUTE } from "@/client/import";
import { createEditorExtensionsV5 } from "@/editor";

const editor = vi.hoisted(() => ({ value: null as unknown }));
vi.mock("../../../../../../src/components/editor/LocalDocument.tsx", () => ({ useLocalEditor: () => editor.value, useLocalIsolatedEditIfAny: () => ({ run: async () => ({ kind: "unchanged", before: { revision: 1 } }) }), useLocalUnconfirmed: () => ({ unconfirmed: false, now: () => false, edits: () => 0 }) }));

import { requestDialog } from "../../../../../../src/components/editor/commands/dialog-request.ts";
import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { ImportHost } from "./ImportHost";
import { importHostHr as hr } from "./messages.hr";
import { WHOLE_IMPORT_ID, WHOLE_SOURCE, wholeBody, wholeReviewBody } from "./whole-import.fixture";
import { wordCitationsHr as t } from "./word-citations.messages.hr";

const D = "33333333-3333-4333-8333-333333333333", A = "77777777-7777-4777-8777-777777777777", I = "22222222-2222-4222-8222-222222222222";
const GET = "student.work-source-records.get", PUT = "student.work-source-records.put", CONFIRM = "work.imports.confirm.post";
const PREVIEW = { importId: I, manifestSha256: "a".repeat(64), source: "import", evidenceKind: "imported", fileFormat: "docx", traces: [], rawByteLength: 4, fileName: "rad.docx",
  baseRevision: 1, expiresAt: "2026-11-25T12:00:00.000Z",
  content: { schemaVersion: 2, sources: [], nodes: [{ type: "paragraph", id: "p1", children: [{ type: "text", text: "Ogledni odlomak", marks: [] }] }] } };
const refusal = (status: number) => ({ ok: false, status, code: "unavailable" });

let root: Root, host: HTMLDivElement, live: Editor, held: Record<string, unknown>[], calls: [string, Record<string, any>][];
/** An answer to give instead of the usual one; `undefined` leaves the usual. */
let withSource = false;
let instead: (id: string, input: Record<string, any>) => unknown;
beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
beforeEach(() => {
  held = []; calls = []; withSource = false; instead = () => undefined;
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
    [DOCX_FILE_REVIEW_ROUTE]: { ok: true, status: 200, body: wholeReviewBody(withSource) },
    [DOCX_FILE_ROUTE]: { ok: true, status: 201, body: wholeBody(withSource && input.body?.citations) },
    "work.checkpoints.post": { ok: true, status: 200, body: { outcome: "saved", revision: 1 } },
    [GET]: { ok: true, status: 200, body: { sources: held.map((record) => ({ id: record.id, record })) } },
    [CONFIRM]: { ok: true, status: 200, body: { importId: input.params?.importId, eventId: "e-1" } },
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
const inWork = () => ((live.state.doc.attrs.sources ?? []) as { id: string }[]).map(({ id }) => id);
const types = () => { const found: string[] = []; live.state.doc.descendants((node) => { found.push(node.type.name); }); return found; };
async function preview(assignmentId: string | undefined = A) {
  act(() => root.render(h(ImportHost, { documentId: D, assignmentId, api: server as unknown as Parameters<typeof ImportHost>[0]["api"] })));
  act(() => { requestDialog("import"); });
  const input = document.querySelector<HTMLInputElement>("input[type=file]")!;
  Object.defineProperty(input, "files", { value: [new File([new Uint8Array(4)], "rad.docx")], configurable: true });
  await press("Pregledaj uvoz");
  await settle();
}

const KINDS = ["table", "image", "formula", "footnote", "hardBreak"];
const routes = () => calls.map(([id]) => id);

describe("a Word file that enters the work whole", () => {
  it("says so in the preview, asks for the file only after the confirmation and inserts every kind with one undo", async () => {
    await preview();
    expect(dialog().textContent).toContain(hr.docxReview.whole);
    expect(dialog().textContent).not.toContain("Uvozom se još ne sprema");
    expect(dialog().textContent).not.toContain(hr.docxReview.omittedNames.image);
    expect(dialog().textContent).toMatch(/vodoravna crta\u00a0\(1\), položaji tabulatora\u00a0\(1\)/u);
    expect(routes().filter((id) => id.startsWith("work."))).toEqual(["work.imports.post", DOCX_FILE_REVIEW_ROUTE]);
    const result = await axe.run(dialog(), { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"] }, rules: { "color-contrast": { enabled: false } } });
    expect(result.violations.map(({ id }) => id)).toEqual([]);

    calls.length = 0;
    await press("Potvrdi uvoz");
    expect(routes()).toEqual(["work.checkpoints.post", DOCX_FILE_ROUTE, CONFIRM]);
    expect(asked(CONFIRM)[0]![1]).toMatchObject({ params: { importId: WHOLE_IMPORT_ID }, body: { importId: WHOLE_IMPORT_ID, manifestSha256: wholeBody().manifestSha256 } });
    for (const kind of KINDS) expect(types().filter((type) => type === kind), kind).toHaveLength(1);
    live.state.doc.descendants((node) => { if (node.isText && node.text !== "Prije.") expect(node.marks.map(({ type }) => type.name)).toContain("imported"); });
    expect(host.textContent).toContain(hr.commentsKept);
    act(() => { live.commands.undo(); });
    expect([types(), live.getText()]).toEqual([["paragraph", "text"], "Prije."]);
  });

  it("says how many pictures could not be stored", async () => {
    instead = (id) => id === DOCX_FILE_ROUTE ? { ok: true, status: 201, body: { ...wholeBody(), omitted: [{ omittedKind: "image", count: 2 }] } } : undefined;
    await preview();
    await press("Potvrdi uvoz");
    expect(host.textContent).toContain(hr.imagesLost(2));
  });

  it("adds the sources of its citations before the import is confirmed", async () => {
    withSource = true;
    await preview();
    expect(dialog().textContent).toContain(t.found(1, 1));
    calls.length = 0;
    await press("Potvrdi uvoz");
    expect(routes()).toEqual(["work.checkpoints.post", DOCX_FILE_ROUTE, GET, PUT, CONFIRM]);
    expect([cited(), inWork()]).toEqual([[WHOLE_SOURCE.id], [WHOLE_SOURCE.id]]);
    expect(types()).toContain("table");
    expect(host.textContent).toContain(t.done(1));
  });

  it("asks for the file without citations when the student does not want them", async () => {
    withSource = true;
    await preview();
    await act(async () => box(t.carry).click());
    await press("Potvrdi uvoz");
    expect(asked(DOCX_FILE_ROUTE)[0]![1].body.citations).toBe(false);
    expect([asked(PUT), cited(), inWork()]).toEqual([[], [], []]);
    expect(types()).toContain("table");
  });

  it.each([["the route is missing", { ok: false, status: 404, code: "not_found" }],
    ["the content cannot be held", { ok: true, status: 201, body: { ...wholeBody(), content: { schemaVersion: 5, sources: [], nodes: [{ type: "horizontalRule", id: I }] } } }]])(
    "imports the text alone only after a second confirmation when %s", async (_name, answer) => {
      instead = (id) => id === DOCX_FILE_ROUTE ? answer : undefined;
      await preview();
      await press("Potvrdi uvoz");
      expect(alert()).toBe(hr.docxReview.textOnly);
      expect([asked(CONFIRM), live.getText()]).toEqual([[], "Prije."]);
      // Now the preview names what stays out, as before this change.
      expect(dialog().textContent).toContain("Uvozom se još ne sprema");
      await press("Potvrdi uvoz");
      expect(asked(DOCX_FILE_ROUTE)).toHaveLength(1);
      expect(asked(CONFIRM)[0]![1].params.importId).toBe(I);
      expect(live.getText()).toContain("Ogledni odlomak");
      expect(types()).not.toContain("table");
    });

  it("keeps the preview and adds nothing when the server cannot answer, and the next try goes through", async () => {
    let down = true;
    instead = (id) => id === DOCX_FILE_ROUTE && down ? refusal(503) : undefined;
    await preview();
    await press("Potvrdi uvoz");
    expect(alert()).toBe(hr.unavailable);
    expect([asked(CONFIRM), live.getText()]).toEqual([[], "Prije."]);
    down = false;
    await press("Potvrdi uvoz");
    expect(types()).toContain("table");
  });
});
