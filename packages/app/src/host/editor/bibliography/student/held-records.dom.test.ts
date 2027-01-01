// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { act, createElement, useReducer, type ReactElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { revisionZeroDocumentV4 } from "@/domain/document/revision-zero";
import { canonicalToTiptapV4, createEditorExtensionsV4, createEditorExtensionsV2 } from "@/editor";
import type { IsolatedEditContext } from "@/components/editor/isolated-edit";
import { bibSources } from "./bibliography-model";
import { MergeDouble } from "./MergeDouble";
import { HeldRecords } from "./HeldRecords";
import { bibliographyStudentHr as t } from "./messages.hr";
import { readHeld, writeHeld, type HeldRecord } from "./source-held";
import { ImportRefs } from "./StudentBibliographyHost";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const api = vi.hoisted(() => ({ check: vi.fn(), proofs: vi.fn(), notes: vi.fn(), isolated: vi.fn(), point: vi.fn() }));
vi.mock("@/components/editor/LocalDocument", async load => ({ ...await load<object>(), useLocalIsolatedEditIfAny: api.isolated, useLocalDocumentId: () => "d" }));
vi.mock("@/client/time-machine", async load => ({ ...await load<object>(), postTimeMachineCheckpoint: api.point }));
vi.mock("./personal-sources", () => ({ personalSources: api.check }));
vi.mock("@/client/source-proofs", async (load) => ({ ...await load<object>(), listProofs: api.proofs }));
vi.mock("@/client/source-notebook", async (load) => ({ ...await load<object>(), readSourceNotes: api.notes }));

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const P = "33333333-3333-4333-8333-333333333333";
const source = (id: string, extra: object = {}) => ({
  id, type: "article", authors: [{ kind: "person", family: "Primjer", given: "Ana" }], year: 2020, title: "Ogledni članak", journal: "Ogledni časopis", ...extra,
});

let dispose = () => {};
beforeEach(() => { localStorage.clear(); api.proofs.mockResolvedValue({ kind: "ok", proofs: [] }); api.notes.mockResolvedValue({ kind: "ready", notes: [] }); });
afterEach(() => dispose());

/** What the sheet still waits for after a change is applied, before it is given back. */
let receipt: Promise<void> | undefined;
afterEach(() => { receipt = undefined; });

async function mount(sources: object[], part: (editor: Editor) => ReactElement, zero?: "blank" | "changed") {
  const blank = revisionZeroDocumentV4();
  const editor = zero === "blank"
    ? new Editor({ extensions: createEditorExtensionsV4(""), content: canonicalToTiptapV4(blank) })
    : new Editor({ extensions: createEditorExtensionsV2(), content: { type: "doc", attrs: { sources },
    content: [{ type: "paragraph", attrs: { nodeId: P }, content: [{ type: "text", text: "Tekst " }, { type: "citation", attrs: { sourceId: B, locator: "7" } }] }] } });
  api.point.mockReset().mockResolvedValue({ kind: "saved", revision: 8 });
  api.isolated.mockReturnValue({
    async run(operation: (context: Pick<IsolatedEditContext, "editor" | "apply" | "current"> & { before: { revision: number; document?: object; segmentHash?: string | null } }) => Promise<boolean>) {
      editor.setEditable(false, false);
      try {
        const value = await operation({ editor, before: zero ? { revision: 0, segmentHash: null, document: zero === "blank" ? blank : { ...blank, sources } } : { revision: 8 }, current: () => true,
          apply(transaction) { editor.view.dispatch(transaction); return editor.state.doc.eq(transaction.doc); } });
        await receipt;
        return { kind: value ? "confirmed" : "unchanged", value };
      } finally { editor.setEditable(true, false); }
    },
  });
  const host = document.createElement("div");
  document.body.append(host);
  let root = createRoot(host);
  const draw = () => act(async () => root.render(part(editor)));
  await draw();
  dispose = () => { act(() => root.unmount()); editor.destroy(); host.remove(); };
  return {
    editor, host, draw,
    list: () => editor.state.doc.attrs.sources as Record<string, unknown>[],
    cited: () => { const ids: unknown[] = []; editor.state.doc.descendants((node) => { if (node.type.name === "citation") ids.push([node.attrs.sourceId, node.attrs.locator]); }); return ids; },
    reopen: async () => { act(() => root.unmount()); root = createRoot(host); await draw(); },
    click: async (label: string) => { await act(async () => {
      [...host.querySelectorAll("button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent) === label)!.click();
    }); await draw(); },
    type: async (value: string) => act(async () => {
      const area = host.querySelector("textarea")!;
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(area, value);
      area.dispatchEvent(new Event("input", { bubbles: true }));
    }),
  };
}
const importer = (editor: Editor) => createElement(ImportRefs, { editor, editable: true, sources: bibSources(editor.getJSON()) });

it("keeps an incomplete record over a reopened window and adds it once it is completed", async () => {
  const view = await mount([], importer);
  await view.type("@book{b, author={Primjer, Ana}, title={Bez nakladnika}, year={2001}, address={Zagreb}}");
  await view.click(t.importRun);
  expect(view.list()).toEqual([]);
  await view.reopen();
  expect(view.host.textContent).toContain(t.missing("nakladnik"));
  await view.click(`${t.complete}: Bez nakladnika`);
  const form = view.host.querySelector("form")!;
  expect(form.querySelector<HTMLInputElement>('[name="place"]')!.value).toBe("Zagreb");
  form.querySelector<HTMLInputElement>('[name="publisher"]')!.value = "Ogledna naklada";
  await act(async () => form.requestSubmit());
  await view.draw();
  expect(view.list()).toMatchObject([{ title: "Bez nakladnika", publisher: "Ogledna naklada", place: "Zagreb" }]);
  expect(view.host.querySelector("[data-held-records]")).toBeNull();
  expect(document.activeElement?.textContent).toBe(t.heldAdded("Bez nakladnika"));
  await view.reopen();
  expect(view.host.querySelector("[data-held-records]")).toBeNull();
});

it("joins a held double into the source, or adds it on its own", async () => {
  const view = await mount([source(A)], importer);
  const record = (volume: string) => `@article{x, author={Primjer, Ana}, title={Ogledni članak}, journal={Ogledni časopis}, year={2020}, volume={${volume}}}`;
  await view.type(record("4"));
  await view.click(t.importRun);
  await view.draw();
  expect(view.host.textContent).toContain(t.heldGains("svezak"));
  await view.click(`${t.heldMerge}: Ogledni članak`);
  expect(view.list()).toEqual([source(A, { volume: "4" })]);
  await view.type(record("5"));
  await view.click(t.importRun);
  await view.draw();
  expect(view.host.textContent).toContain(t.heldDiffers("svezak"));
  await view.click(`${t.heldSeparate}: Ogledni članak`);
  expect(view.list()).toHaveLength(2);
});

// A success message over a held sheet invites typing that the work does not take.
it("says imported or added only once the sheet is given back", async () => {
  const view = await mount([], importer);
  await view.type("@book{a, author={Primjer, Ana}, title={Ogledna knjiga}, year={2021}, publisher={Naklada}, address={Zagreb}}\n"
    + "@book{b, author={Primjer, Ana}, title={Bez nakladnika}, year={2001}, address={Zagreb}}");
  let release = () => {};
  receipt = new Promise((resolve) => { release = resolve; });
  await view.click(t.importRun);
  expect(view.list()).toHaveLength(1);
  expect(view.editor.isEditable).toBe(false);
  expect(view.host.textContent).not.toContain(t.imported(1, 0));
  await act(async () => release());
  expect(view.editor.isEditable).toBe(true);
  expect(view.host.textContent).toContain(t.imported(1, 0) + t.importedIncomplete(1));

  await view.click(`${t.complete}: Bez nakladnika`);
  const form = view.host.querySelector("form")!;
  form.querySelector<HTMLInputElement>('[name="publisher"]')!.value = "Ogledna naklada";
  receipt = new Promise((resolve) => { release = resolve; });
  await act(async () => form.requestSubmit());
  await view.draw();
  expect(view.list()).toHaveLength(2);
  expect(view.host.textContent).not.toContain(t.heldAdded("Bez nakladnika"));
  await act(async () => release());
  await view.draw();
  expect(view.host.textContent).toContain(t.heldAdded("Bez nakladnika"));
});

const doubles = [source(A), source(B, { pages: "1–9" })];
const merger = (assignmentId?: string) => (editor: Editor) => {
  const [first, second] = bibSources({ attrs: { sources: doubles } });
  return createElement(MergeDouble, { documentId: "d", assignmentId, editor, first: first!, second: second!, editable: true, onMerged: () => {} });
};

it.each([{ kind: "unavailable" }, { kind: "saved", revision: 9 }, { kind: "alreadySaved", revision: 7 }])(
  "preserves both sources and citations without the exact recovery point %o", async result => {
    const view = await mount(doubles, merger());
    api.point.mockResolvedValueOnce(result);
    await view.click(`${t.mergeKeepFirst}: Ogledni članak`);
    expect(view.list()).toEqual(doubles);
    expect(view.cited()).toEqual([[B, "7"]]);
    expect(api.point).toHaveBeenCalledExactlyOnceWith("d", "Prije spajanja izvora", undefined, 8);
    expect(view.host.textContent).toContain(t.heldFailed);
    api.point.mockResolvedValueOnce({ kind: "alreadySaved", revision: 8 });
    await view.click(`${t.mergeKeepFirst}: Ogledni članak`);
    expect(view.cited()).toEqual([[A, "7"]]);
  },
);

it("ignores a delayed checkpoint after reopening and blocks a second choice while saving", async () => {
  const view = await mount(doubles, merger());
  let finish!: () => void;
  api.point.mockReturnValueOnce(new Promise(resolve => {
    finish = () => resolve({ kind: "saved", revision: 8 });
  }));
  await view.click(`${t.mergeKeepFirst}: Ogledni članak`);
  expect(view.host.textContent).toContain(t.mergeSaving);
  await view.click(`${t.mergeKeepSecond}: Ogledni članak`);
  expect(api.point).toHaveBeenCalledTimes(1);
  await view.reopen();
  await act(async () => finish());
  expect(view.list()).toEqual(doubles);
  expect(view.cited()).toEqual([[B, "7"]]);
});

it("joins two sources in one step: citations move, empty fields fill, undo brings both back", async () => {
  const view = await mount(doubles, merger());
  await view.click(`${t.mergeKeepFirst}: Ogledni članak`);
  expect(view.list()).toEqual([source(A, { pages: "1–9" })]);
  expect(view.cited()).toEqual([[A, "7"]]);
  act(() => void view.editor.commands.undo());
  expect(view.list()).toEqual(doubles);
  expect(view.cited()).toEqual([[B, "7"]]);
});

it("does not drop a source that has proofs or notes, nor one it could not ask about", async () => {
  const view = await mount(doubles, merger("44444444-4444-4444-8444-444444444444"));
  api.notes.mockResolvedValueOnce({ kind: "ready", notes: [{}] });
  await view.click(`${t.mergeKeepFirst}: Ogledni članak`);
  expect(view.host.textContent).toContain(t.mergeOwn(t.mergeSecond));
  api.proofs.mockResolvedValueOnce({ kind: "greska", code: "unknown" });
  await view.click(`${t.mergeKeepSecond}: Ogledni članak`);
  expect(view.host.textContent).toContain(t.mergeUnknown);
  expect(view.list()).toEqual(doubles);
  await view.click(`${t.mergeKeepSecond}: Ogledni članak`);
  expect(view.list()).toEqual([doubles[1]]);
});

it.each(["before", "after", "stable"])("checks an unregistered pair around the checkpoint: %s", async phase => {
  const view = await mount(doubles, merger("44444444-4444-4444-8444-444444444444"));
  api.proofs.mockResolvedValueOnce({ kind: "greska", code: "not_found" });
  api.notes.mockResolvedValueOnce({ kind: "unavailable", notFound: true });
  api.check.mockReset().mockResolvedValueOnce(phase !== "before").mockResolvedValueOnce(phase === "stable");
  await view.click(`${t.mergeKeepFirst}: Ogledni članak`);
  expect(api.point).toHaveBeenCalledTimes(phase === "before" ? 0 : 1);
  expect(api.check).toHaveBeenCalledTimes(phase === "before" ? 1 : 2);
  expect(view.list()).toEqual(phase === "stable" ? [source(A, { pages: "1–9" })] : doubles);
  expect(view.cited()).toEqual([[phase === "stable" ? A : B, "7"]]);
});

it("does not use a partial or unavailable answer as permission to join", async () => {
  const view = await mount(doubles, merger("44444444-4444-4444-8444-444444444444"));
  api.check.mockReset().mockResolvedValue(true);
  for (const result of [{ kind: "unavailable" }, { kind: "signedOut" }, { kind: "ready", notes: [] }]) {
    api.proofs.mockResolvedValueOnce({ kind: "greska", code: "not_found" });
    api.notes.mockResolvedValueOnce(result);
    await view.click(`${t.mergeKeepFirst}: Ogledni članak`);
  }
  expect(api.check).not.toHaveBeenCalled();
  expect(api.point).not.toHaveBeenCalled();
  expect(view.list()).toEqual(doubles);
});

function delayedCheck() {
  let finish!: () => void;
  api.proofs.mockReturnValueOnce(new Promise((resolve) => {
    finish = () => resolve({ kind: "ok", proofs: [] });
  }));
  return () => act(async () => finish());
}

it.each([A, B])("requires a fresh choice if source %s changes during the proof check", async (changed) => {
  const finish = delayedCheck();
  const onMerged = vi.fn();
  const view = await mount(doubles, (editor) => {
    const [first, second] = bibSources(editor.getJSON());
    if (!first || !second) return createElement("div");
    return createElement(MergeDouble, { documentId: "d", assignmentId: "assignment", editor,
      first, second, editable: true, onMerged });
  });
  const label = `${t.mergeKeepFirst}: Ogledni članak`;
  await view.click(label);
  await view.click(`${t.mergeKeepSecond}: Ogledni članak`);
  expect(api.proofs).toHaveBeenCalledTimes(1);
  const updated = doubles.map((s) => s.id === changed ? { ...s, pages: "12–15" } : s);
  view.editor.view.dispatch(view.editor.state.tr.setDocAttribute("sources", updated));
  await view.draw();
  await finish();
  expect(view.list()).toEqual(updated);
  expect(view.cited()).toEqual([[B, "7"]]);
  expect(onMerged).not.toHaveBeenCalled();
  expect(view.host.textContent).toContain(t.heldFailed);
  await view.click(label);
  expect(api.proofs).toHaveBeenCalledTimes(2);
  expect(onMerged).toHaveBeenCalledExactlyOnceWith(A, B);
  expect(view.list()).toEqual([source(A, { pages: "12–15" })]);
  expect(view.cited()).toEqual([[A, "7"]]);
});

it("ignores a proof check from a previous window, even if the same pair is displayed again", async () => {
  const finish = delayedCheck();
  const view = await mount(doubles, merger("assignment"));
  await view.click(`${t.mergeKeepFirst}: Ogledni članak`);
  await view.reopen();
  await finish();
  expect(view.list()).toEqual(doubles);
  expect(view.cited()).toEqual([[B, "7"]]);
  await view.click(`${t.mergeKeepSecond}: Ogledni članak`);
  expect(view.list()).toEqual([doubles[1]]);
});

it("retries after a rejected check and preserves unrelated edits made while waiting", async () => {
  const view = await mount(doubles, merger("assignment"));
  const label = `${t.mergeKeepFirst}: Ogledni članak`;
  api.notes.mockRejectedValueOnce(new Error("offline"));
  await view.click(label);
  expect(view.host.textContent).toContain(t.mergeUnknown);
  expect(view.list()).toEqual(doubles);
  const finish = delayedCheck();
  await view.click(label);
  view.editor.view.dispatch(view.editor.state.tr.insertText("Uvod. ", 1));
  await finish();
  expect(view.list()).toEqual([source(A, { pages: "1–9" })]);
  expect(view.cited()).toEqual([[A, "7"]]);
  expect(view.editor.state.doc.textContent).toContain("Uvod. Tekst");
});

const mergeLabel = `${t.heldMerge}: Ogledni članak`;
const incoming = "@article{x, author={Primjer, Ana}, title={Ogledni članak}, journal={Ogledni časopis}, year={2020}, volume={4}, doi={10.5555/a}}";

it("keeps the import when a source id now belongs to a different work, even before redraw", async () => {
  const view = await mount([source(B)], importer);
  await view.type(incoming);
  await view.click(t.importRun);
  const changed = [source(B, { title: "Drugi članak", year: 2024 })];
  view.editor.view.dispatch(view.editor.state.tr.setDocAttribute("sources", changed));
  await view.click(mergeLabel);
  expect(view.list()).toEqual(changed);
  expect(view.cited()).toEqual([[B, "7"]]);
  expect(view.host.textContent).toContain(t.heldFailed);
  await view.reopen();
  expect(view.host.textContent).toContain(t.heldReady);
  expect(view.host.querySelector(`[aria-label="${mergeLabel}"]`)).toBeNull();
  await view.click(`${t.heldAdd}: Ogledni članak`);
  expect(view.list()).toMatchObject([...changed, { title: "Ogledni članak", volume: "4" }]);
});

it("keeps the exact DOI match from one batch over reopening and retries a refused edit", async () => {
  const view = await mount([], importer);
  await view.type(incoming.replace("Ogledni članak", "Prvi naslov").replace("volume={4}, ", "") + "\n" + incoming);
  await view.click(t.importRun);
  await view.reopen();
  const key = new PluginKey();
  view.editor.registerPlugin(new Plugin({ key, filterTransaction: () => false }));
  await view.click(mergeLabel);
  expect(view.host.textContent).toContain(t.heldFailed);
  expect(view.list()[0]?.volume).toBeUndefined();
  view.editor.unregisterPlugin(key);
  await view.click(mergeLabel);
  expect(view.list()).toMatchObject([{ title: "Prvi naslov", volume: "4" }]);
  expect(view.host.querySelector("[data-held-records]")).toBeNull();
});

it("does not override conflicting live DOIs with the id from the import", async () => {
  const view = await mount([source(B)], importer);
  await view.type(incoming);
  await view.click(t.importRun);
  const changed = [source(B, { url: "https://doi.org/10.5555/b" })];
  view.editor.view.dispatch(view.editor.state.tr.setDocAttribute("sources", changed));
  await view.click(mergeLabel);
  expect(view.list()).toEqual(changed);
  await view.reopen();
  expect(view.host.querySelector(`[aria-label="${mergeLabel}"]`)).toBeNull();
  expect(view.host.textContent).toContain(t.heldReady);
});

it("reads older held records and ignores an invalid DOI hint without discarding the record", () => {
  const item: HeldRecord = { n: 1, of: B, record: { type: "article", title: "Tekst", authors: [] } };
  writeHeld("d", [item]);
  expect(readHeld("d")).toEqual([item]);
  const data = JSON.stringify([{ ...item, doiMatch: { type: "article", title: "Tekst", year: "2021" } }]);
  expect(readHeld("d", { getItem: () => data, setItem: () => {} })).toEqual([item]);
});

it.each([{ kind: "unavailable" }, { kind: "saved", revision: 9 }, { kind: "alreadySaved", revision: 7 }])(
  "retains a held record after a missing or different merge point %o", async result => {
    const view = await mount([source(B)], importer);
    await view.type(incoming);
    await view.click(t.importRun);
    const before = readHeld("d");
    expect(before).toHaveLength(1);
    api.point.mockResolvedValueOnce(result);
    await view.click(mergeLabel);
    expect(view.list()).toEqual([source(B)]);
    expect(readHeld("d")).toEqual(before);
    expect(api.point).toHaveBeenCalledExactlyOnceWith("d", t.mergePoint, undefined, 8);
    await view.reopen();
    api.point.mockResolvedValueOnce({ kind: "alreadySaved", revision: 8 });
    await view.click(mergeLabel);
    expect(readHeld("d")).toEqual([]);
    expect(view.list()).toMatchObject([{ id: B, volume: "4" }]);
    expect(view.cited()).toEqual([[B, "7"]]);
  },
);

it("does not apply an old held decision after the window is reopened", async () => {
  const view = await mount([source(B)], importer);
  await view.type(incoming);
  await view.click(t.importRun);
  let finish!: () => void;
  api.point.mockReturnValueOnce(new Promise(resolve => {
    finish = () => resolve({ kind: "saved", revision: 8 });
  }));
  await view.click(mergeLabel);
  await view.reopen();
  await act(async () => finish());
  expect(view.list()).toEqual([source(B)]);
  expect(readHeld("d")).toHaveLength(1);
});

it("does not overwrite a new held list while the checkpoint is in flight", async () => {
  const view = await mount([source(B)], importer);
  await view.type(incoming);
  await view.click(t.importRun);
  const updated = [{ ...readHeld("d")[0]!, n: 9 }];
  api.point.mockImplementationOnce(async () => {
    writeHeld("d", updated);
    return { kind: "saved", revision: 8 };
  });
  await view.click(mergeLabel);
  expect(readHeld("d")).toEqual(updated);
  expect(view.list()).toEqual([source(B)]);
  expect(view.host.textContent).toContain(t.heldFailed);
});

it("does not settle a row already replaced on this device before the click", async () => {
  const view = await mount([source(B)], importer);
  await view.type(incoming);
  await view.click(t.importRun);
  writeHeld("d", []);
  await view.click(mergeLabel);
  expect(api.point).not.toHaveBeenCalled();
  expect(view.list()).toEqual([source(B)]);
  expect(view.host.textContent).toContain(t.heldFailed);
});

it("preserves a different waiting list even if it changed before the panel mounted", async () => {
  const item: HeldRecord = { n: 1, of: B, record: { ...source(B), authors: [{ kind: "person", family: "Primjer", given: "Ana" }], volume: "4" } };
  const newer = [{ ...item, n: 2 }];
  writeHeld("d", newer);
  const onChange = vi.fn();
  const view = await mount([source(B)], editor => createElement(HeldRecords, {
    documentId: "d", editor, editable: true, sources: bibSources(editor.getJSON()), held: [item], onChange,
  }));
  await view.click(mergeLabel);
  expect(api.point).not.toHaveBeenCalled();
  expect(onChange).not.toHaveBeenCalled();
  expect(readHeld("d")).toEqual(newer);
  expect(view.list()).toEqual([source(B)]);
});

it("keeps a second tab's waiting source when a later import leaves the old list on screen", async () => {
  const view = await mount([source(B)], importer);
  await view.type(incoming);
  await view.click(t.importRun);
  const previous = readHeld("d");
  expect(previous).toHaveLength(1);
  const first = previous[0]!;
  const other = { ...first, n: 11, record: { ...first.record, title: "Iz druge kartice" } };
  writeHeld("d", [...previous, other]);
  await view.type(incoming.replace("Ogledni članak", "Zasebna knjiga").replace("10.5555/a", "10.5555/b"));
  await view.click(t.importRun);
  expect(view.list()).toHaveLength(2);
  expect(readHeld("d")).toHaveLength(2);
  await view.click(mergeLabel);
  expect(readHeld("d")).toContainEqual(other);
  expect(api.point).toHaveBeenCalledExactlyOnceWith("d", "Prije uvoza", undefined, 8);
});

const freshSource = incoming.replace("Ogledni članak", "Zasebna knjiga").replace("10.5555/a", "10.5555/b");

it("requires a point on the matching revision before adding a source from a file", async () => {
  const view = await mount([source(B)], importer);
  await view.type(freshSource);
  api.point.mockResolvedValueOnce({ kind: "saved", revision: 9 });
  await view.click(t.importRun);
  expect(view.list()).toEqual([source(B)]);
  expect(api.point).toHaveBeenCalledExactlyOnceWith("d", "Prije uvoza", undefined, 8);
  expect((view.host.querySelector("textarea") as HTMLTextAreaElement).value).toBe(freshSource);
  await view.click(t.importRun);
  expect(view.list()).toHaveLength(2);
});

it("does not overwrite pending rows from a second tab when an import adds another duplicate", async () => {
  const view = await mount([source(B)], importer);
  await view.type(incoming);
  await view.click(t.importRun);
  const previous = readHeld("d");
  const first = previous[0]!;
  const other = { ...first, n: 11, record: { ...first.record, title: "Iz druge kartice" } };
  writeHeld("d", [...previous, other]);
  await view.type(incoming.replace("volume={4}", "volume={7}"));
  await view.click(t.importRun);
  expect(readHeld("d")).toContainEqual(other);
  expect(api.point).not.toHaveBeenCalled();
});

it("reports a refused checkpoint after the editor's temporary lock is released", async () => {
  const view = await mount([source(B)], editor => createElement(ImportRefs, {
    editor, editable: editor.isEditable, sources: bibSources(editor.getJSON()),
  }));
  await view.type(incoming);
  await view.click(t.importRun);
  let finish!: () => void;
  api.point.mockReturnValueOnce(new Promise(resolve => { finish = () => resolve({ kind: "failed" }); }));
  await view.click(mergeLabel);
  expect(view.editor.isEditable).toBe(false);
  expect(view.host.textContent).toContain(t.importReadOnly);
  await act(async () => finish());
  await view.draw();
  expect(view.host.textContent).toContain(t.heldFailed);
  expect(view.list()).toEqual([source(B)]);
  expect(readHeld("d")).toHaveLength(1);
});

it("preserves newer input while waiting for an import point", async () => {
  const view = await mount([source(B)], importer);
  await view.type(freshSource);
  let finish!: () => void;
  api.point.mockReturnValueOnce(new Promise(resolve => {
    finish = () => resolve({ kind: "saved", revision: 8 });
  }));
  await view.click(t.importRun);
  await view.type(incoming);
  await act(async () => finish());
  expect(view.list()).toEqual([source(B)]);
  expect(view.host.querySelector("textarea")!.value).toBe(incoming);
});


it.each(["blank", "changed"] as const)("checks the contents of revision zero before import (%s)", async mode => {
  const view = await mount(mode === "blank" ? [] : [source(B)], importer, mode);
  await view.type(freshSource);
  await view.click(t.importRun);
  expect(api.point).not.toHaveBeenCalled();
  if (mode === "blank") expect(view.list()).toMatchObject([{ title: "Zasebna knjiga" }]);
  else expect(view.list()).toEqual([source(B)]);
});

it("leaves a mixed import intact if a second tab changes pending rows while the checkpoint is in flight", async () => {
  const view = await mount([source(B)], importer);
  await view.type(incoming);
  await view.click(t.importRun);
  const updated = [{ ...readHeld("d")[0]!, n: 9 }];
  api.point.mockImplementationOnce(async () => {
    writeHeld("d", updated);
    return { kind: "saved", revision: 8 };
  });
  const batch = [freshSource, incoming.replace("volume={4}", "volume={7}")].join("\n");
  await view.type(batch);
  await view.click(t.importRun);
  expect(api.point).toHaveBeenCalledExactlyOnceWith("d", "Prije uvoza", undefined, 8);
  expect(readHeld("d")).toEqual(updated);
  expect(view.list()).toEqual([source(B)]);
  expect(view.host.querySelector("textarea")!.value).toBe(batch);
  expect(view.host.textContent).toContain(t.importRefused);
});

it.each([t.heldRemove, t.heldSeparate])("preserves the other tab's pending rows on %s", async action => {
  const view = await mount([source(B)], importer);
  await view.type(incoming);
  await view.click(t.importRun);
  const previous = readHeld("d");
  const first = previous[0]!;
  const updated = [...previous, { ...first, n: 11, record: { ...first.record, title: "Iz druge kartice" } }];
  writeHeld("d", updated);
  await view.click(`${action}: Ogledni članak`);
  expect(readHeld("d")).toEqual(updated);
  expect(view.list()).toEqual([source(B)]);
  expect(view.host.textContent).toContain(t.heldFailed);
  expect(api.point).not.toHaveBeenCalled();
});

it("keeps a completed source on the waiting list after a refused checkpoint", async () => {
  const view = await mount([], importer);
  await view.type("@book{b, author={Primjer, Ana}, title={Bez nakladnika}, year={2001}, address={Zagreb}}");
  await view.click(t.importRun);
  const previous = readHeld("d");
  await view.click(`${t.complete}: Bez nakladnika`);
  const form = view.host.querySelector("form")!;
  form.querySelector<HTMLInputElement>('[name="publisher"]')!.value = "Ogledna naklada";
  api.point.mockResolvedValueOnce({ kind: "failed" });
  await act(async () => form.requestSubmit());
  await view.draw();
  expect(api.point).toHaveBeenCalledExactlyOnceWith("d", "Prije uvoza", undefined, 8);
  expect(view.list()).toEqual([]);
  expect(readHeld("d")).toEqual(previous);
  expect(view.host.textContent).toContain(t.heldFailed);
  expect(view.host.querySelector<HTMLInputElement>('[name="publisher"]')?.value).toBe("Ogledna naklada");
});

it("leaves the document alone if a second tab changes the list during separate addition", async () => {
  const view = await mount([source(B)], importer);
  await view.type(incoming);
  await view.click(t.importRun);
  const updated = [{ ...readHeld("d")[0]!, n: 9 }];
  api.point.mockImplementationOnce(async () => {
    writeHeld("d", updated);
    return { kind: "saved", revision: 8 };
  });
  await view.click(`${t.heldSeparate}: Ogledni članak`);
  expect(view.list()).toEqual([source(B)]);
  expect(readHeld("d")).toEqual(updated);
  expect(view.host.textContent).toContain(t.heldFailed);
});

it("reports local storage failure without offering a separate source twice", async () => {
  const view = await mount([source(B)], importer);
  await view.type(incoming);
  await view.click(t.importRun);
  const write = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("quota"); });
  try {
    await view.click(`${t.heldRemove}: Ogledni članak`);
    expect(view.host.textContent).toContain(t.heldFailed);
    expect(readHeld("d")).toHaveLength(1);
    await view.click(`${t.heldSeparate}: Ogledni članak`);
    expect(view.list()).toHaveLength(2);
    expect(view.host.textContent).toContain(t.heldUpdateFailed);
    expect(view.host.querySelector("[data-held-records]")).toBeNull();
  } finally { write.mockRestore(); }
});

it.each([true, false])("reads the current editing right after an applied import finishes, editable=%s", async resumeEditing => {
  function Host({ editor }: { editor: Editor }) {
    const [, refresh] = useReducer((n: number) => n + 1, 0);
    return createElement(ImportRefs, {
      editor, editable: editor.isEditable, sources: bibSources(editor.getJSON()), onSettled: refresh,
    });
  }
  const view = await mount([source(B)], editor => createElement(Host, { editor }));
  let resume!: () => void;
  const saving = new Promise<void>(resolve => { resume = resolve; });
  api.isolated.mockReturnValue({
    async run(operation: (context: Pick<IsolatedEditContext, "editor" | "apply" | "current"> & { before: { revision: number } }) => Promise<boolean>) {
      const { editor } = view;
      editor.setEditable(false, false);
      try {
        const value = await operation({ editor, before: { revision: 8 }, current: () => true,
          apply(transaction) { editor.view.dispatch(transaction); return editor.state.doc.eq(transaction.doc); } });
        await saving;
        return { kind: "confirmed", value };
      } finally { editor.setEditable(resumeEditing, false); }
    },
  });
  await view.type(freshSource);
  await view.click(t.importRun);
  expect(api.point).toHaveBeenCalledOnce();
  expect(view.list()).toHaveLength(2);
  expect(view.editor.isEditable).toBe(false);
  const message = () => [...view.host.querySelectorAll('[role="status"]')].find(item => item.textContent === t.imported(1, 0))!;
  // Nothing claims success over the held sheet, and the form stays out of reach.
  expect(message()).toBeUndefined();
  expect(view.host.querySelector("textarea")!.closest("[hidden]")).not.toBeNull();
  await act(async () => resume());
  expect(view.editor.isEditable).toBe(resumeEditing);
  expect(message().closest("[hidden]") === null).toBe(resumeEditing);
  expect(view.list()).toHaveLength(2);
});
