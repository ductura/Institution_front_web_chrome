// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { createEditorExtensionsV4 } from "@/editor";
import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";

// WEB-GDOCS: the buttons and dialogs over a fake api and a fake editor. Invented ids and text.
const editor = vi.hoisted(() => ({ value: null as null | Record<string, unknown>, signedOut: false }));
vi.mock("../../../../../../src/components/editor/LocalDocument.tsx", () => ({ useLocalEditor: () => editor.value, useLocalSignedOut: () => editor.signedOut, useLocalIsolatedEditIfAny: () => ({ run: async () => ({ kind: "unchanged", before: { revision: 1 } }) }), useLocalUnconfirmed: () => ({ unconfirmed: false, now: () => false, edits: () => 0 }) }));
const insert = vi.hoisted(() => vi.fn<typeof import("../import/insert-imported").insertImported>(() => true));
vi.mock("../import/insert-imported", () => ({ insertImported: insert }));

import { GdocsHost } from "./GdocsHost";

const D = "33333333-3333-4333-8333-333333333333";
const I = "22222222-2222-4222-8222-222222222222";
const REF = "izmisljeni-dokument.1";
const URL_OK = "https://docs.google.com/document/d/izmisljena-oznaka-1234567890/edit";
const ok = (body: unknown, status = 200) => ({ ok: true, status, body });
const status = (enabled: boolean, connected: boolean) => ok({ enabled, connected });
const PREVIEW = ok({
  importId: I, manifestSha256: "a".repeat(64), source: "import", evidenceKind: "imported", importKind: "cloud-version", fileFormat: "docx",
  content: { schemaVersion: 2, sources: [], nodes: [{ type: "paragraph", id: "p1", children: [{ type: "text", text: "Ogledni tekst iz Googlea.", marks: [] }] }] },
  traces: [], rawByteLength: 10, fileName: null, savedAt: "2026-12-01T10:05:00.000Z", baseRevision: 1, expiresAt: "2026-12-20T12:00:00.000Z",
}, 201);
const VERSIONS = ok({ provider: "google", fileRef: REF, complete: false, versions: [{ versionId: "v1", savedAt: "2026-12-01T10:05:00.000Z", byteLength: 10 }] });

let root: Root;
let host: HTMLDivElement;
beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };
});
beforeEach(() => { host = document.createElement("div"); document.body.append(host); root = createRoot(host); editor.value = { isDestroyed: false, isEditable: true, state: { doc: {} } }; editor.signedOut = false; insert.mockReset(); });
afterEach(() => { act(() => root.unmount()); host.remove(); });

const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
const all = () => [...document.body.querySelectorAll("button")];
const button = (text: string) => all().find((b) => b.textContent === text) ?? all().find((b) => b.textContent?.startsWith(text));
async function mount(answers: Record<string, unknown>) {
  const calls: { id: string; input: unknown }[] = [];
  const api = (async (id: string, input: unknown) => { calls.push({ id, input }); return ({ "work.checkpoints.post": ok({ outcome: "saved", revision: 1 }), ...answers })[id]; }) as never;
  act(() => root.render(h(GdocsHost, { documentId: D, call: api })));
  await settle();
  return calls;
}
async function click(text: string) { await act(async () => button(text)!.click()); await settle(); }
async function type(value: string) {
  const input = document.body.querySelector<HTMLInputElement>("#gdocs-datoteka")!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

describe("GdocsHost", () => {
  it("draws nothing while the feature is off, and when the status cannot be read", async () => {
    await mount({ "gdocs.status.get": status(false, false) });
    expect(button("Uvezi iz Google Docsa")).toBeUndefined();
    expect(button("Izvezi u Google Docs")).toBeUndefined();
    act(() => root.unmount()); root = createRoot(host);
    await mount({ "gdocs.status.get": { ok: false, status: 503, code: "unavailable" } });
    expect(all()).toHaveLength(0);
  });

  it("shows both buttons when on, and no import button when the work cannot be edited", async () => {
    await mount({ "gdocs.status.get": status(true, true) });
    expect(button("Uvezi iz Google Docsa")).toBeDefined();
    expect(button("Izvezi u Google Docs")).toBeDefined();
    // ED-RAD-POPIS: each is a row of the Rad tab (icon, title, chevron) that can be focused.
    expect(button("Uvezi iz Google Docsa")!.querySelectorAll("svg")).toHaveLength(2);
    expect(button("Izvezi u Google Docs")!.querySelector("b")?.textContent).toBe("Izvezi u Google Docs");
    button("Izvezi u Google Docs")!.focus();
    expect(document.activeElement).toBe(button("Izvezi u Google Docs"));
    act(() => root.unmount()); root = createRoot(host);
    editor.value = { isDestroyed: false, isEditable: false };
    await mount({ "gdocs.status.get": status(true, true) });
    expect(button("Uvezi iz Google Docsa")).toBeUndefined();
    expect(button("Izvezi u Google Docs")).toBeDefined();
  });

  it("asks for the consent page when no Google account is connected", async () => {
    const calls = await mount({
      "gdocs.status.get": status(true, false),
      "gdocs.connect.post": ok({ authorizationUrl: "https://google.example/odobrenje", expiresAt: "2026-12-13T10:00:00.000Z" }),
    });
    await click("Izvezi u Google Docs");
    await click("Poveži Google račun");
    expect(calls.find((c) => c.id === "gdocs.connect.post")).toBeTruthy();
    expect(document.body.querySelector("a")?.getAttribute("href")).toBe("https://google.example/odobrenje");
    expect(calls.map((c) => c.id)).not.toContain("work.gdocs-export.post");
  });

  it("exports the work and links to the new Google document", async () => {
    const calls = await mount({
      "gdocs.status.get": status(true, true),
      "work.gdocs-export.post": ok({ fileId: "izmisljena-oznaka-1234567890", documentUrl: URL_OK, revision: 4 }),
    });
    await click("Izvezi u Google Docs");
    await click("Izvezi");
    expect(calls.find((c) => c.id === "work.gdocs-export.post")?.input).toMatchObject({ params: { documentId: D } });
    expect(document.body.querySelector(`a[href="${URL_OK}"]`)).not.toBeNull();
    expect(document.body.textContent).toContain("Izvezena je izmjena 4.");
  });

  it("says plainly that the Google account is not connected when the export is refused with 409", async () => {
    await mount({
      "gdocs.status.get": status(true, true),
      "work.gdocs-export.post": { ok: false, status: 409, code: "cloud_not_connected" },
    });
    await click("Izvezi u Google Docs");
    await click("Izvezi");
    expect(document.body.querySelector("[role=alert]")?.textContent).toContain("nije povezan");
    expect(button("Poveži Google račun")).toBeDefined();
  });

  it("imports only after the preview is confirmed, as imported text", async () => {
    const calls = await mount({
      "gdocs.status.get": status(true, true),
      "work.cloud-imports.versions.get": VERSIONS,
      "work.cloud-imports.versions.post": PREVIEW,
      "work.imports.confirm.post": ok({ importId: I, eventId: "e1" }),
    });
    await click("Uvezi iz Google Docsa");
    await type(REF);
    await click("Prikaži verzije");
    expect(calls.find((c) => c.id === "work.cloud-imports.versions.get")?.input).toMatchObject({ params: { documentId: D, provider: "google" } });
    await click("Pregledaj");
    expect(document.body.textContent).toContain("Ogledni tekst iz Googlea.");
    expect(insert).not.toHaveBeenCalled();
    expect(calls.map((c) => c.id)).not.toContain("work.imports.confirm.post");
    await click("Potvrdi uvoz");
    expect(calls.map((c) => c.id)).toContain("work.imports.confirm.post");
    expect(insert).toHaveBeenCalledOnce();
  });

  it("does not insert text when the server refuses to confirm", async () => {
    await mount({
      "gdocs.status.get": status(true, true),
      "work.cloud-imports.versions.get": VERSIONS,
      "work.cloud-imports.versions.post": PREVIEW,
      "work.imports.confirm.post": { ok: false, status: 409, code: "import_revision_changed" },
    });
    await click("Uvezi iz Google Docsa");
    await type(REF);
    await click("Prikaži verzije");
    await click("Pregledaj");
    await click("Potvrdi uvoz");
    expect(insert).not.toHaveBeenCalled();
    expect(document.body.querySelector("[role=alert]")?.textContent).toContain("promijenio");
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
      const actual = await vi.importActual<typeof import("../import/insert-imported")>("../import/insert-imported");
      insert.mockImplementationOnce(actual.insertImported);
      const calls = await mount({
        "gdocs.status.get": status(true, true),
        "work.cloud-imports.versions.get": VERSIONS,
        "work.cloud-imports.versions.post": PREVIEW,
        "work.imports.confirm.post": pending,
      });
      await click("Uvezi iz Google Docsa");
      await type(REF);
      await click("Prikaži verzije");
      await click("Pregledaj");
      await click("Potvrdi uvoz");
      expect(calls.at(-1)?.id).toBe("work.imports.confirm.post");
      expect(sheet.commands.undo()).toBe(true);
      const changed = sheet.state.doc;
      expect(changed.textContent).toBe("");
      await act(async () => release(ok({ importId: I, eventId: "e1" })));
      await settle();
      expect(sheet.state.doc.textContent).toBe("");
      expect(sheet.state.doc).toBe(changed);
      expect(document.body.textContent).toContain("Poslužitelj je potvrdio uvoz, ali tekst nije umetnut");
    } finally {
      sheet.destroy();
    }
  });

  it.each(["work.checkpoints.post", "work.imports.confirm.post"])("does not continue when editing ends during %s", async (step) => {
    let release!: (answer: unknown) => void;
    const calls = await mount({
      "gdocs.status.get": status(true, true),
      "work.cloud-imports.versions.get": VERSIONS,
      "work.cloud-imports.versions.post": PREVIEW,
      "work.imports.confirm.post": ok({ importId: I, eventId: "e1" }),
      [step]: new Promise(resolve => { release = resolve; }),
    });
    await click("Uvezi iz Google Docsa");
    await type(REF);
    await click("Prikaži verzije");
    await click("Pregledaj");
    await click("Potvrdi uvoz");
    expect(calls.at(-1)?.id).toBe(step);
    editor.value!.isEditable = false;
    await act(async () => release(step === "work.checkpoints.post"
      ? ok({ outcome: "saved", revision: 1 }) : ok({ importId: I, eventId: "e1" })));
    expect(calls.at(-1)?.id).toBe(step);
    expect(insert).not.toHaveBeenCalled();
    expect(document.body.textContent).not.toContain("Uvezeno");
  });

  it("cannot be dismissed while the confirmation is pending, and still inserts the text when it answers", async () => {
    let release: (value: unknown) => void = () => undefined;
    const pending = new Promise((resolve) => { release = resolve; });
    const answers: Record<string, unknown> = {
      "gdocs.status.get": status(true, true),
      "work.cloud-imports.versions.get": VERSIONS,
      "work.cloud-imports.versions.post": PREVIEW,
      "work.checkpoints.post": ok({ outcome: "saved", revision: 1 }),
    };
    const api = (async (id: string) => (id === "work.imports.confirm.post" ? pending : answers[id])) as never;
    act(() => root.render(h(GdocsHost, { documentId: D, call: api })));
    await settle();
    await click("Uvezi iz Google Docsa");
    await type(REF);
    await click("Prikaži verzije");
    await click("Pregledaj");
    await act(async () => button("Potvrdi uvoz")!.click());
    expect(button("Odustani")?.disabled).toBe(true);
    const dialog = document.body.querySelector("dialog")!;
    await act(async () => { dialog.dispatchEvent(new Event("cancel", { cancelable: true })); dialog.dispatchEvent(new Event("close")); });
    await settle();
    expect(document.body.textContent).toContain("Ogledni tekst iz Googlea.");
    await act(async () => { release(ok({ importId: I, eventId: "e1" })); });
    await settle();
    expect(insert).toHaveBeenCalledOnce();
  });

  it("clears an open preview, the buttons and a pending confirmation when the editor session ends", async () => {
    let release!: (value: unknown) => void;
    const pending = new Promise((resolve) => { release = resolve; });
    const answers: Record<string, unknown> = {
      "gdocs.status.get": status(true, true),
      "work.cloud-imports.versions.get": VERSIONS,
      "work.cloud-imports.versions.post": PREVIEW,
      "work.checkpoints.post": ok({ outcome: "saved", revision: 1 }),
    };
    const api = (async (id: string) => (id === "work.imports.confirm.post" ? pending : answers[id])) as never;
    const render = () => act(() => root.render(h(GdocsHost, { documentId: D, call: api })));
    render();
    await settle();
    await click("Uvezi iz Google Docsa");
    await type(REF);
    await click("Prikaži verzije");
    await click("Pregledaj");
    expect(document.body.textContent).toContain("Ogledni tekst iz Googlea.");
    await act(async () => button("Potvrdi uvoz")!.click());
    editor.signedOut = true;
    render();
    await settle();
    expect(document.body.textContent).not.toContain("Ogledni tekst iz Googlea.");
    expect(all()).toHaveLength(0);
    await act(async () => { release(ok({ importId: I, eventId: "e1" })); });
    await settle();
    expect(insert).not.toHaveBeenCalled();
    editor.signedOut = false;
    render();
    await settle();
    expect(document.body.textContent).not.toContain("Ogledni tekst iz Googlea.");
    expect(button("Potvrdi uvoz")).toBeUndefined();
  });

  it("refuses a malformed document reference without a request", async () => {
    const calls = await mount({ "gdocs.status.get": status(true, true) });
    await click("Uvezi iz Google Docsa");
    await type("../zlo ime");
    await click("Prikaži verzije");
    expect(calls.map((c) => c.id)).toEqual(["gdocs.status.get"]);
    expect(document.body.querySelector("[role=alert]")?.textContent).toContain("nije ispravna");
  });
});
