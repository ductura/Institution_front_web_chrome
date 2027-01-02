// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { undoDepth } from "@tiptap/pm/history";
import type { Transaction } from "@tiptap/pm/state";
import { afterEach, describe, expect, it, vi } from "vitest";

import { originOfChange, OriginTracker } from "@/components/editor/origin/origin-tracker";
import { createEditorExtensionsV4, insertStoredParagraph } from "@/editor";
import { NO_OBSERVATION, sourceOfChange } from "@/editor";
import { V4_CORE_EXTENSIONS } from "../../../../../../../packages/editor-core/src/editor/extensions-v4";

import { insertParagraph, missingParagraphs, type StoredVersion } from "./paragraph";
import { paragraphRestoring } from "./use-paragraph-restore";

/** R19, invented text and ids only. */
const A = "aaaaaaaa-0000-4000-8000-aaaaaaaaaaaa";
const B = "bbbbbbbb-0000-4000-8000-bbbbbbbbbbbb";
const C = "cccccccc-0000-4000-8000-cccccccccccc";
const D = "dddddddd-0000-4000-8000-dddddddddddd";

let editor: Editor | null = null;
afterEach(() => { editor?.destroy(); editor = null; });

function sheet(blocks: Record<string, string>) {
  editor = new Editor({
    element: document.createElement("div"), enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: createEditorExtensionsV4(),
    content: { type: "doc", content: Object.entries(blocks).map(([nodeId, text]) => ({ type: "paragraph", attrs: { nodeId }, content: [{ type: "text", text }] })) },
  });
  const e = editor;
  const tracker = new OriginTracker();
  e.on("transaction", ({ transaction, appendedTransactions }: { transaction: Transaction; appendedTransactions: Transaction[] }) => {
    const all = [transaction, ...appendedTransactions];
    if (all.some((tr) => tr.docChanged)) tracker.apply(all, originOfChange(all, sourceOfChange(all, NO_OBSERVATION)), undoDepth(e.state));
  });
  const texts = () => {
    const out: string[] = [];
    e.state.doc.forEach((node) => { out.push(node.textContent); });
    return out;
  };
  const kinds = () => {
    const confirmed = new Map<string, string>();
    e.state.doc.forEach((node) => { confirmed.set(node.attrs.nodeId, node.textContent); });
    return tracker.segmentsFor(confirmed).map((s) => [s.blockId, s.kind]);
  };
  return { e, texts, kinds };
}

const version = (blocks: Record<string, string>): StoredVersion => ({
  document: { schemaVersion: 4, sources: [], nodes: Object.entries(blocks).map(([id, text]) =>
    ({ type: "paragraph", id, children: [{ type: "text", text, marks: [] }] })) } as unknown as StoredVersion["document"],
  origins: Object.entries(blocks).map(([blockId, text]) => ({ blockId, start: 0, end: text.length, kind: "pasted_unknown" as const })),
});

describe("one removed paragraph comes back at the end of the work (R19, R-12)", () => {
  const earlier = version({ [C]: "Prvi.", [A]: "Ostao.", [B]: "Obrisan." });

  it("lists what the work no longer has", () => {
    const s = sheet({ [A]: "Ostao.", [D]: "Novi." });
    expect(missingParagraphs(s.e, earlier)).toEqual([
      { id: C, text: "Prvi.", whole: true },
      { id: B, text: "Obrisan.", whole: true },
    ]);
  });

  it("goes to the end with the origin of that version, and neither the rest nor the version changes", () => {
    const s = sheet({ [A]: "Ostao.", [D]: "Novi." });
    const before = structuredClone(earlier);
    expect(insertParagraph(s.e, earlier, 4, C)).not.toBeNull();
    expect(insertParagraph(s.e, earlier, 4, B)).not.toBeNull();
    expect(s.texts()).toEqual(["Ostao.", "Novi.", "Prvi.", "Obrisan."]);
    expect(s.kinds()).toEqual([[C, "pasted_unknown"], [B, "pasted_unknown"]]);
    expect(earlier).toEqual(before);
    expect(insertParagraph(s.e, earlier, 4, B)).toBeNull();
  });

  it("is undone as the exact insert; a paragraph changed meanwhile stays", () => {
    const s = sheet({ [A]: "Ostao." });
    const undo = insertParagraph(s.e, earlier, 4, B)!;
    expect(undo()).toBe(true);
    expect(s.texts()).toEqual(["Ostao."]);
    const again = insertParagraph(s.e, earlier, 4, B)!;
    s.e.view.dispatch(s.e.state.tr.insertText("Uz to. ", s.e.state.doc.child(0).nodeSize + 1));
    expect(again()).toBe(false);
    expect(s.texts()).toEqual(["Ostao.", "Uz to. Obrisan."]);
  });

  it("lists a paragraph with a footnote but never puts back a part of it", () => {
    const noted = { ...earlier, document: { ...earlier.document, nodes: [
      { type: "paragraph", id: B, children: [{ type: "text", text: "S bilješkom.", marks: [] }, { type: "footnote", text: "Ogledna bilješka." }] },
      { type: "paragraph", id: C, children: [{ type: "footnote", text: "Samo bilješka." }] },
      { type: "paragraph", id: D, children: [] },
    ] } as never };
    const s = sheet({ [A]: "Ostao." });
    expect(missingParagraphs(s.e, noted)).toEqual([{ id: B, text: "S bilješkom.", whole: false }, { id: C, text: "", whole: false }]);
    expect(insertParagraph(s.e, noted, 4, B)).toBeNull();
    expect(s.texts()).toEqual(["Ostao."]);
  });

  it("does nothing on a work that cannot be written", () => {
    const s = sheet({ [A]: "Ostao." });
    s.e.setEditable(false);
    expect(insertParagraph(s.e, earlier, 4, B)).toBeNull();
    expect(s.texts()).toEqual(["Ostao."]);
  });

  it("offers nothing when the version cannot be read", async () => {
    const s = sheet({ [A]: "Ostao." });
    const call = vi.fn(async () => ({ ok: false, status: 503 }));
    const restoring = paragraphRestoring("rad", () => s.e, call as never);
    expect(await restoring.read(1)).toBeNull();
    expect(restoring.restore(1, B)).toBeNull();
  });
});

describe("insertStoredParagraph takes only a plain paragraph of a stored version (R19)", () => {
  const stored = version({ [A]: "Ostao.", [B]: "Obrisan." }).document as never;

  it.each([
    ["an id the sheet already holds", stored, A, 0],
    ["an id the version does not have", stored, D, 0],
    ["a place inside a block", stored, B, 1],
    ["a version the validator refuses", { schemaVersion: 4, sources: [], nodes: [{ type: "paragraph", id: B }] } as never, B, 0],
  ])("refuses %s", (_name, doc, id, at) => {
    const s = sheet({ [A]: "Ostao." });
    expect(insertStoredParagraph(s.e.view, doc, id as string, at as number)).toBe(false);
    expect(s.texts()).toEqual(["Ostao."]);
  });

  it("refuses a mark that changes the text", () => {
    const s = sheet({ [A]: "Ostao." });
    expect(insertStoredParagraph(s.e.view, stored, B, 0, (tr) => { tr.insertText("Tuđe", 1); })).toBe(false);
    expect(s.texts()).toEqual(["Ostao."]);
  });
});
