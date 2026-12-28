// @vitest-environment jsdom
// Real dialog, Studio codec, generated client, editor and canonical save.
// Only the transport is simulated, with one receipt per package in this work.
import { File as LocalFile } from "node:buffer";
import { webcrypto } from "node:crypto";
import { Editor } from "@tiptap/core";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createApi } from "@/client/api";
import { canonicalToTiptapV4, createEditorExtensionsV4, tiptapToCanonicalV4 } from "@/editor";
import { studioFixture } from "../../../../e2e/studio-fixture";
import { StudioImport } from "./StudioImport";
import codec from "./studio-codec.js";
import { captureStudioTarget } from "./studio-insert";
import { loadStudioResume, saveStudioResume, studioResumeKey } from "./studio-resume";

// R-139: the naming of the earlier state has its own tests; here only the Studio requests are counted.
vi.mock("../../../../../../src/client/time-machine.ts", () => ({ postTimeMachineCheckpoint: async () => ({ kind: "saved", revision: 1 }) }));
vi.mock("../../../../../../src/components/editor/LocalDocument.tsx", () => ({ useLocalIsolatedEditIfAny: () => ({ run: async () => ({ kind: "unchanged", before: { revision: 1 } }) }), useLocalUnconfirmed: () => ({ unconfirmed: false, now: () => false, edits: () => 0 }) }));

const documentId = "33333333-3333-4333-8333-333333333333";
const assignmentId = "44444444-4444-4444-8444-444444444444";
const studentId = "55555555-5555-4555-8555-555555555555";
const subset = [0, 2, 4, 5];
const click = async (item: HTMLElement) => { await act(async () => item.click()); };
const button = (text: string) => [...document.querySelectorAll("button")].find(b => b.textContent === text)!;
const checks = () => [...document.querySelectorAll<HTMLInputElement>("fieldset input[type=checkbox]")];
const checked = () => checks().flatMap((box, i) => box.checked ? [i] : []);
const consent = () => document.querySelector<HTMLInputElement>("label > input:not(fieldset input)")!;
async function until(ready: () => unknown) {
  for (let attempt = 0; attempt < 250; attempt++) {
    if (ready()) return;
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 5)); });
  }
  throw Error("Dialog did not settle: " + document.body.textContent);
}

function service(loss: "image" | "receipt") {
  const calls: string[] = [], packages: string[] = [], histories: boolean[] = [];
  const kinds: string[][] = [];
  const stored = new Map<string, string>();
  const receipts = new Map<string, string>();
  let uploads = 0;
  const client = () => createApi({ baseUrl: "https://example.invalid", fetchImpl: async (url, init) => {
    const path = String(url);
    calls.push(path);
    const data = JSON.parse(String(init?.body));
    if (path.endsWith("/imports/studio")) {
      const pkg = await codec.readPackage(Uint8Array.from(Buffer.from(data.fileBase64, "base64")));
      if (!pkg.ok || pkg.manifest.packageHash !== data.packageHash) throw Error("Bad package");
      packages.push(data.fileBase64);
      kinds.push(pkg.blocks.map(b => b.kind));
      histories.push(pkg.blocks.some(b => !!b.history?.length));
      const key = pkg.manifest.packageHash;
      const repeated = receipts.has(key);
      if (!repeated) receipts.set(key, webcrypto.randomUUID());
      if (loss === "receipt" && packages.length === 1) throw Error("Response lost after commit");
      return Response.json({ importId: receipts.get(key), packageHash: key, repeated,
        acceptedIds: pkg.blocks.map(b => b.id), skippedIds: [] });
    }
    if (!path.endsWith("/attachments")) throw Error("Unexpected request");
    const bytes = Uint8Array.from(Buffer.from(data.imageBase64, "base64"));
    const sha = await codec.sha256(bytes);
    if (++uploads === 2 && loss === "image") throw Error("Disconnected during upload");
    const created = !stored.has(sha);
    if (created) stored.set(sha, webcrypto.randomUUID());
    return Response.json({ attachmentId: stored.get(sha), attachmentSha256: sha, mediaType: "image/png",
      byteSize: bytes.length, pixelWidth: 288, pixelHeight: 168, created });
  } });
  return { calls, packages, kinds, histories, stored, receipts, client };
}

let editor: Editor;
let root: Root | undefined;
let host: HTMLElement;
function close() {
  const current = root;
  if (current) act(() => current.unmount());
  root = undefined;
  host?.remove();
}
function restart(previous?: Editor) {
  close();
  const saved = previous && tiptapToCanonicalV4(previous.getJSON());
  if (saved && !saved.ok) throw Error("Invalid canonical save");
  const content = saved ? canonicalToTiptapV4(JSON.parse(JSON.stringify(saved.doc))) :
    { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Uvod" }] }] };
  previous?.destroy();
  editor = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV4(""), content });
  editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
}
beforeEach(() => {
  vi.stubGlobal("crypto", webcrypto);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  HTMLDialogElement.prototype.showModal ??= function () { this.open = true; };
  HTMLDialogElement.prototype.close ??= function () { this.open = false; };
  restart();
});
afterEach(() => {
  close();
  editor.destroy();
  localStorage.clear();
  sessionStorage.clear();
  vi.unstubAllGlobals();
});

async function mount(s: ReturnType<typeof service>, options: { wrongFile?: boolean; studentId?: string; documentId?: string } = {}) {
  close();
  host = document.createElement("main");
  document.body.appendChild(host);
  root = createRoot(host);
  let bytes = await studioFixture();
  if (options.wrongFile) {
    // Same filename and same block IDs, different source export.
    const pkg = await codec.readPackage(bytes);
    if (!pkg.ok) throw Error("Invalid fixture");
    bytes = await codec.createPackage({ blocks: pkg.blocks, studioVersion: pkg.manifest.studio, exportedAt: "2026-12-03T11:00:00.000Z" });
  }
  const file = new LocalFile([Uint8Array.from(bytes)], "primjer.ductura") as unknown as File;
  const events = { cancel: false, done: "" };
  await act(async () => root!.render(h(StudioImport, {
    editor, documentId: options.documentId ?? documentId, studentId: options.studentId ?? studentId,
    assignmentId, client: s.client(), target: captureStudioTarget(editor), initialFile: file,
    onClose: () => { events.cancel = true; }, onDone: message => { events.done = message; },
  })));
  await until(() => checks().length === 6);
  return events;
}
async function interrupt(s: ReturnType<typeof service>, history: boolean) {
  const events = await mount(s);
  expect(checked()).toEqual([]);
  for (const i of subset) await click(checks()[i]!);
  if (history) await click(consent());
  expect(s.calls).toEqual([]);
  await click(button("Potvrdi uvoz"));
  await until(() => document.querySelector("[role=alert]"));
  expect(s.histories).toEqual([history]);
  expect(s.kinds).toEqual([["text", "ink", "code", "image"]]);
  expect(s.receipts.size).toBe(1);
  expect(editor.state.doc.textContent).toBe("Uvod");
  await click(button("Odustani"));
  expect(events.cancel).toBe(true);
  restart(editor);
}

for (const loss of ["image", "receipt"] as const) {
  it("restores only the selected blocks after " + loss + " loss and inserts them once with renewed consent", async () => {
    const s = service(loss);
    await interrupt(s, true);
    const count = s.calls.length;
    expect(s.stored.size).toBe(loss === "image" ? 1 : 0);
    const events = await mount(s);
    expect(checked()).toEqual(subset);
    expect(consent().checked).toBe(false);
    expect(button("Nastavi prijenos").disabled).toBe(true);
    await click(consent());
    expect(s.calls).toHaveLength(count);
    await click(button("Nastavi prijenos"));
    await until(() => events.done);
    expect(s.packages).toHaveLength(2);
    expect(s.packages[1]).toBe(s.packages[0]);
    expect(s.histories).toEqual([true, true]);
    expect(s.receipts.size).toBe(1);
    expect(s.stored.size).toBe(2);
    expect(editor.state.doc.textContent.match(/Iz Studija · /g)).toHaveLength(subset.length);
    restart(editor);
    const saved = editor.getJSON();
    const sent = s.calls.length;
    await mount(s);
    expect(checked()).toEqual([]);
    for (const i of subset) await click(checks()[i]!);
    await click(button("Potvrdi uvoz"));
    await until(() => document.querySelector("[role=alert]")?.textContent?.includes("već su u radu"));
    expect(editor.getJSON()).toEqual(saved);
    expect(s.calls).toHaveLength(sent);
  });
}

it("isolates pending selections by student, work and source export and keeps history excluded", async () => {
  const s = service("image");
  await interrupt(s, false);
  const sent = s.calls.length;
  for (const options of [{ wrongFile: true }, { studentId: webcrypto.randomUUID() }, { documentId: webcrypto.randomUUID() }]) {
    await mount(s, options);
    expect(checked()).toEqual([]);
    expect(button("Zaboravi nastavak")).toBeUndefined();
  }
  const events = await mount(s);
  expect(checked()).toEqual(subset);
  expect(consent().checked).toBe(false);
  expect(s.calls).toHaveLength(sent);
  await click(button("Nastavi prijenos"));
  await until(() => events.done);
  expect(s.histories).toEqual([false, false]);
  expect(s.receipts.size).toBe(1);
});

it("forgets an interrupted selection without contacting the server", async () => {
  const s = service("image");
  await interrupt(s, true);
  const sent = s.calls.length;
  await mount(s);
  await click(button("Zaboravi nastavak"));
  restart(editor);
  await mount(s);
  expect(checked()).toEqual([]);
  expect(button("Zaboravi nastavak")).toBeUndefined();
  expect(s.calls).toHaveLength(sent);
});

it("offers recovery if the editor was lost after insertion but before a durable save", async () => {
  const s = service("receipt");
  await interrupt(s, false);
  const first = await mount(s);
  await click(button("Nastavi prijenos"));
  await until(() => first.done);
  expect(editor.state.doc.textContent.match(/Iz Studija · /g)).toHaveLength(subset.length);
  const sent = s.calls.length;
  // Reopening the dialog on this same editor must not count as a save.
  await mount(s);
  expect(checked()).toEqual([]);
  expect(s.calls).toHaveLength(sent);
  // Discard the unsaved editor and reopen the last durable revision (just the introduction).
  close();
  editor.destroy();
  restart();
  expect(editor.state.doc.textContent).toBe("Uvod");
  const second = await mount(s);
  expect(checked()).toEqual(subset);
  expect(s.calls).toHaveLength(sent);
  await click(button("Nastavi prijenos"));
  await until(() => second.done);
  expect(s.receipts.size).toBe(1);
  expect(s.stored.size).toBe(2);
  expect(editor.state.doc.textContent.match(/Iz Studija · /g)).toHaveLength(subset.length);
});

it("does not overwrite a different selection saved by another tab after preview", async () => {
  const s = service("image");
  await interrupt(s, false);
  const sent = s.calls.length;
  await mount(s);
  expect(checked()).toEqual(subset);
  const file = new LocalFile([Uint8Array.from(await studioFixture())], "primjer.ductura") as unknown as File;
  const key = await studioResumeKey({ studentId, documentId }, file);
  const original = loadStudioResume(key)!;
  const other = { selectedIds: original.selectedIds.slice(1), includeHistory: false };
  expect(saveStudioResume(key, other)).toBe(true);
  await click(button("Nastavi prijenos"));
  await until(() => document.querySelector("[role=alert]")?.textContent?.includes("U drugom prozoru"));
  expect(loadStudioResume(key)).toEqual(other);
  expect(s.calls).toHaveLength(sent);
  expect(editor.state.doc.textContent).toBe("Uvod");
});

it("stops a partial duplicate before posting the same receipt for a different insertion", async () => {
  const s = service("receipt");
  await interrupt(s, false);
  const first = await mount(s);
  await click(button("Nastavi prijenos"));
  await until(() => first.done);
  const sent = s.calls.length;
  close();
  // Only the first block survived an edit to the restored document.
  const content = editor.getJSON().content!;
  const labels = content.flatMap((node, i) => {
    const run = node.content?.[0];
    return run && "text" in run && run.text.startsWith("Iz Studija · ") ? [i] : [];
  });
  expect(labels).toHaveLength(subset.length);
  editor.commands.setContent({ type: "doc", content: content.slice(0, labels[1]) });
  restart(editor);
  const before = editor.getJSON();
  await mount(s);
  expect(checked()).toEqual(subset);
  await click(button("Nastavi prijenos"));
  await until(() => document.querySelector("[role=alert]")?.textContent?.includes("Dio spremljenog odabira"));
  expect(editor.getJSON()).toEqual(before);
  expect(s.calls).toHaveLength(sent);
});
