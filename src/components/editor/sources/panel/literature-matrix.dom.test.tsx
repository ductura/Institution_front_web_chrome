// @vitest-environment jsdom
import { webcrypto } from "node:crypto";
import { Editor } from "@tiptap/core";
import { Plugin, TextSelection } from "@tiptap/pm/state";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { BareEditorProvider } from "@/components/editor/LocalDocument";
import { createEditorExtensionsV4, createEditorExtensionsV5 } from "@/editor/schema";
import { V4_CORE_EXTENSIONS } from "@/editor/extensions-v4";
import { tiptapToCanonicalV4 } from "@/editor/interop-v4";
import { NO_OBSERVATION, recordWithSource } from "@/editor/source";
import { originOfChange } from "../../origin/origin-tracker";
import { EvidenceRecorder } from "@/editor/capture";
import { createBrowserAcademicReplayer } from "@/domain/forensics/replay/edit-steps-versioned-browser-replayer";
import { replayEvidenceSegmentsV2 } from "@/domain/forensics/evidence-replay-v2";
import type { JcsJsonValue } from "@/domain/forensics/jcs";
import SourceList from "./SourceList";
import { matrixHr as t } from "./literature-matrix.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
if (!globalThis.crypto?.subtle) vi.stubGlobal("crypto", webcrypto);
HTMLDialogElement.prototype.showModal ??= function () { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function () { this.removeAttribute("open"); };

let editor: Editor;
let root: Root;
let host: HTMLDivElement;
const sources = ["Prvi", "Drugi", "Treći"].map((title) => ({
  id: crypto.randomUUID(), type: "book", title, year: 2026, publisher: "Ogled", place: "Grad",
  authors: [{ kind: "organization", name: "Institut" }],
}));
const items = sources.map(({ id, title }) => ({ id, entry: title, cited: false }));
const button = (name: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === name)!;
const click = (name: string) => act(async () => button(name).click());
const check = (index: number) => act(async () => host.querySelectorAll<HTMLInputElement>("dialog input")[index]!.click());

beforeEach(async () => {
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  editor = new Editor({ extensions: createEditorExtensionsV4(), enableCoreExtensions: V4_CORE_EXTENSIONS,
    content: { type: "doc", attrs: { sources }, content: ["Prije.", "Poslije."].map((text) =>
      ({ type: "paragraph", attrs: { nodeId: crypto.randomUUID() }, content: [{ type: "text", text }] })) } });
  editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, 7, 1)));
  await act(async () => root.render(<BareEditorProvider editor={editor}>
    <SourceList editable items={items} onCite={() => undefined} onDetails={() => true} />
  </BareEditorProvider>));
  await click(t.title);
  expect(button(t.insert).disabled).toBe(true);
  await check(2);
  await check(0);
});
afterEach(() => { act(() => root.unmount()); editor.destroy(); host.remove(); });

it("inserts only selected sources as editable rows, replays and undoes one table without replacing text", async () => {
  const { doc, selection } = editor.state;
  const initial = tiptapToCanonicalV4(editor.getJSON());
  if (!initial.ok) throw new Error("Invalid test document");
  const recorder = new EvidenceRecorder(undefined, 4);
  const origins: ReturnType<typeof originOfChange>[] = [];
  editor.on("transaction", ({ transaction, appendedTransactions }) => {
    if (!transaction.docChanged) return;
    const group = [transaction, ...appendedTransactions];
    const source = recordWithSource(recorder, group, NO_OBSERVATION, 0);
    origins.push(originOfChange(group, source));
    recorder.close();
  });
  await click(t.insert);
  expect(origins).toEqual([null]);
  const next = editor.state.doc;
  expect(next.childCount).toBe(3);
  expect(next.child(0).eq(doc.child(0))).toBe(true);
  expect(next.child(2).eq(doc.child(1))).toBe(true);
  expect(next.attrs.sources).toEqual(sources);
  expect(editor.state.selection.toJSON()).toEqual(selection.toJSON());
  expect(next.child(1).attrs.rows).toEqual([
    ["Izvor", "Pitanje", "Metoda", "Nalaz", "Ograničenje"],
    ["Institut (2026). Prvi", "", "", "", ""],
    ["Institut (2026). Treći", "", "", "", ""],
  ]);
  expect(editor.commands.undo()).toBe(true);
  expect(editor.state.doc.eq(doc)).toBe(true);
  const built = await recorder.takeSegment({
    documentId: "rad", sessionId: "sesija", segmentId: "segment", evidenceProfileId: "profil",
    sequenceFrom: 1, predecessorSegmentHash: null,
  });
  expect(built!.segment.events).toHaveLength(2);
  const replay = await replayEvidenceSegmentsV2(initial.doc as unknown as JcsJsonValue, [built!.segment], createBrowserAcademicReplayer(4));
  expect(replay).toMatchObject({ ok: true, documentSha256: built!.segment.finalDocumentHash });
});

it.each(["cancel", "removed", "readonly", "refused"])("never reports an insertion after %s", async (reason) => {
  if (reason === "removed") editor.view.dispatch(editor.state.tr.setDocAttribute("sources", sources.slice(1)));
  if (reason === "readonly") editor.setEditable(false);
  if (reason === "refused") editor.registerPlugin(new Plugin({ filterTransaction: (tr) => !tr.docChanged }));
  const { doc } = editor.state;
  await click(reason === "cancel" ? t.cancel : t.insert);
  expect(editor.state.doc.eq(doc)).toBe(true);
  expect(host.textContent).not.toContain(t.done);
  if (reason !== "cancel") {
    expect(host.querySelectorAll("dialog input:checked")).toHaveLength(2);
    expect(host.textContent).toContain(reason === "removed" ? t.changed : t.refused);
  }
});

it("does not reuse a selection when another work has the same source ids", async () => {
  const other = new Editor({ extensions: createEditorExtensionsV4(), enableCoreExtensions: V4_CORE_EXTENSIONS,
    content: editor.getJSON() });
  try {
    await act(async () => root.render(<BareEditorProvider editor={other}>
      <SourceList editable items={items} onCite={() => undefined} onDetails={() => true} />
    </BareEditorProvider>));
    expect(host.querySelector("dialog[open]")).toBeNull();
    await click(t.title);
    expect(host.querySelectorAll("dialog input:checked")).toHaveLength(0);
    expect(button(t.insert).disabled).toBe(true);
  } finally {
    other.destroy();
  }
});

it("uses a 500-character title once for a v5 source without authors, and falls back to the title for oversized labels", async () => {
  const title = "A".repeat(500);
  const longTitle = "B".repeat(500);
  const records = [
    { id: sources[0]!.id, type: "book", title, year: 2026 },
    { id: sources[1]!.id, type: "book", title: longTitle, authors: [
      { kind: "organization", name: "C".repeat(300) }, { kind: "organization", name: "D".repeat(300) },
    ] },
  ];
  const other = new Editor({ extensions: createEditorExtensionsV5(), enableCoreExtensions: V4_CORE_EXTENSIONS,
    content: { ...editor.getJSON(), attrs: { sources: records } } });
  try {
    await act(async () => root.render(<BareEditorProvider editor={other}>
      <SourceList editable items={items.slice(0, 2)} onCite={() => undefined} onDetails={() => true} />
    </BareEditorProvider>));
    await click(t.title);
    await check(0);
    await check(1);
    await click(t.insert);
    const rows = other.state.doc.child(1).attrs.rows;
    expect(rows?.[1]?.[0]).toBe(`${title} (2026)`);
    expect(rows?.[2]?.[0]).toBe(longTitle);
    expect(other.state.doc.attrs.sources).toEqual(records);
  } finally {
    other.destroy();
  }
});
