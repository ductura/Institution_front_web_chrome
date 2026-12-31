// @vitest-environment jsdom
import { webcrypto } from "node:crypto";
import { Editor } from "@tiptap/core";
import { Plugin, TextSelection } from "@tiptap/pm/state";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { BareEditorProvider } from "@/components/editor/LocalDocument";
import { createEditorExtensionsV4 } from "@/editor/schema";
import { V4_CORE_EXTENSIONS } from "@/editor/extensions-v4";
import { tiptapToCanonicalV4 } from "@/editor/interop-v4";
import { changeOf, EvidenceRecorder } from "@/editor/capture";
import { createBrowserAcademicReplayer } from "@/domain/forensics/replay/edit-steps-versioned-browser-replayer";
import { replayEvidenceSegmentsV2 } from "@/domain/forensics/evidence-replay-v2";
import type { JcsJsonValue } from "@/domain/forensics/jcs";
import { SearchStrategy } from "./SearchStrategy";
import { searchStrategyHr as t } from "./search-strategy.hr";

HTMLDialogElement.prototype.showModal ??= function () { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function () { this.removeAttribute("open"); };

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
if (!globalThis.crypto?.subtle) vi.stubGlobal("crypto", webcrypto);

let editor: Editor;
let root: Root;
let host: HTMLDivElement;
const outerCancel = vi.fn();
const fields = () => [...host.querySelectorAll("input")];
const byName = (name: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === name)!;
const button = () => byName(t.insert);
const insert = () => act(async () => button().click());
const openWindow = () => act(async () => byName(t.title).click());
beforeEach(async () => {
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  editor = new Editor({ extensions: createEditorExtensionsV4(), enableCoreExtensions: V4_CORE_EXTENSIONS,
    content: { type: "doc", attrs: { sources: [] }, content: ["Građa.", "Zaključak."].map((text) =>
      ({ type: "paragraph", attrs: { nodeId: crypto.randomUUID() }, content: [{ type: "text", text }] })) } });
  editor.commands.setTextSelection({ from: 1, to: 5 });
  await act(async () => root.render(<div {...{ onCancel: outerCancel }}><BareEditorProvider editor={editor}><SearchStrategy documentId="a" /></BareEditorProvider></div>));
  // The panel holds one row; the form stands in its own window.
  expect(fields()).toHaveLength(0);
  await openWindow();
  expect(button().disabled).toBe(true);
  await act(async () => {
    fields().forEach((input, i) => {
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      set.call(input, ["Hrčak", "more AND otoci", "Radovi na hrvatskom", "2026-11-05"][i]);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
  });
  expect(button().disabled).toBe(false);
});
afterEach(() => { act(() => root.unmount()); editor.destroy(); host.remove(); });

it("inserts a single recorded paragraph without replacing selected words and undoes it", async () => {
  const before = editor.state.doc;
  expect(before.textContent).toBe("Građa.Zaključak.");
  const initial = tiptapToCanonicalV4(editor.getJSON());
  if (!initial.ok) throw new Error("Invalid test document");
  const recorder = new EvidenceRecorder(undefined, 4);
  editor.on("transaction", ({ transaction, appendedTransactions }) => {
    if (!transaction.docChanged) return;
    recorder.record(changeOf([transaction, ...appendedTransactions], "editor", 0));
    recorder.close();
  });
  await insert();
  const doc = editor.state.doc;
  expect(doc.childCount).toBe(3);
  expect(doc.child(0).eq(before.child(0))).toBe(true);
  expect(doc.child(2).eq(before.child(1))).toBe(true);
  expect(doc.child(1).textContent).toBe(t.record("Hrčak", "more AND otoci", "05.11.2026.", "Radovi na hrvatskom"));
  expect(host.querySelector("dialog[open]")).toBeNull();
  expect(host.textContent).toContain(t.done);
  await openWindow();
  expect(button().disabled).toBe(true);
  expect(editor.commands.undo()).toBe(true);
  expect(editor.state.doc.eq(before)).toBe(true);
  const built = await recorder.takeSegment({
    documentId: "rad", sessionId: "sesija", segmentId: "segment", evidenceProfileId: "profil",
    sequenceFrom: 1, predecessorSegmentHash: null,
  });
  expect(built!.segment.events).toHaveLength(2);
  const replay = await replayEvidenceSegmentsV2(initial.doc as unknown as JcsJsonValue, [built!.segment], createBrowserAcademicReplayer(4));
  expect(replay).toMatchObject({ ok: true, documentSha256: built!.segment.finalDocumentHash });
});

it("closes its window on Escape without passing it to the drawer around it", async () => {
  outerCancel.mockClear();
  await act(async () => { host.querySelector("dialog")!.dispatchEvent(new Event("cancel", { cancelable: true })); });
  expect(host.querySelector("dialog[open]")).toBeNull();
  expect(outerCancel).not.toHaveBeenCalled();
});

it.each(["readonly", "filter"])("keeps the draft and the work intact on %s refusal", async (reason) => {
  const before = editor.state.doc;
  if (reason === "readonly") editor.setEditable(false);
  else editor.registerPlugin(new Plugin({ filterTransaction: (tr) => !tr.docChanged }));
  await insert();
  expect(editor.state.doc.eq(before)).toBe(true);
  expect(fields()[0]?.value).toBe("Hrčak");
  expect(host.textContent).not.toContain(t.done);
});

it.each(["forward", "backward", "cursor"])("preserves a %s selection at the end of a paragraph", async (direction) => {
  const { doc, tr } = editor.state;
  const end = doc.child(0).nodeSize - 1;
  const anchor = direction === "forward" ? 1 : end;
  const head = direction === "backward" ? 1 : end;
  const selection = TextSelection.create(doc, anchor, head);
  editor.view.dispatch(tr.setSelection(selection));
  await insert();
  expect(editor.state.doc.childCount).toBe(3);
  expect(editor.state.selection.toJSON()).toEqual(selection.toJSON());
  expect(editor.commands.undo()).toBe(true);
  expect(editor.state.doc.eq(doc)).toBe(true);
  expect(editor.state.selection.toJSON()).toEqual(selection.toJSON());
});
