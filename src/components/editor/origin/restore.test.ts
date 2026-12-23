// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { undoDepth } from "@tiptap/pm/history";
import type { Transaction } from "@tiptap/pm/state";
import { afterEach, describe, expect, it } from "vitest";

import { NO_OBSERVATION, replaceWithStoredDocumentV4, sourceOfChange } from "@/editor";
import type { OriginSegment, SegmentKind } from "@/client/origin-segments";

import { V4_CORE_EXTENSIONS } from "../../../../packages/editor-core/src/editor/extensions-v4";
import { createEditorExtensionsV4 } from "../../../../packages/editor-core/src/editor/schema";
import { asAppChange, asRestore, originOfChange, OriginTracker } from "./origin-tracker";
import { applyRestoredDocument } from "../../../../packages/app/src/host/student/document-history/restore/restore-editor";

/**
 * ORIG-VRACANJE-WEB: text a restore puts back takes the ranges the server keeps for the restored revision. Without
 * them, or where they do not fit that version's own text, it is unknown_input: never text without a kind and never
 * a kind the version did not have. Invented text and ids only.
 */

const A = "aaaaaaaa-0000-4000-8000-aaaaaaaaaaaa";
const B = "bbbbbbbb-0000-4000-8000-bbbbbbbbbbbb";
const C = "cccccccc-0000-4000-8000-cccccccccccc";

let editor: Editor | null = null;
afterEach(() => { editor?.destroy(); editor = null; });

const paragraphs = (blocks: Record<string, string>) =>
  Object.entries(blocks).map(([nodeId, text]) => ({ type: "paragraph", attrs: { nodeId }, content: text === "" ? [] : [{ type: "text", text }] }));

function sheet(blocks: Record<string, string> = { [A]: "Sadašnji tekst." }) {
  editor = new Editor({
    element: document.createElement("div"), enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: createEditorExtensionsV4(),
    content: { type: "doc", content: paragraphs(blocks) },
  });
  const e = editor;
  const tracker = new OriginTracker();
  /** The kind the next change takes; undefined: from its evidence source, as the editor decides it. */
  let next: SegmentKind | undefined;
  e.on("transaction", ({ transaction, appendedTransactions }: { transaction: Transaction; appendedTransactions: Transaction[] }) => {
    const all = [transaction, ...appendedTransactions];
    if (!all.some((tr) => tr.docChanged)) return;
    tracker.apply(all, next ?? originOfChange(all, sourceOfChange(all, NO_OBSERVATION)), undoDepth(e.state));
    next = undefined;
  });
  /** The whole sheet replaced by `version`, as a restore declares it, or undeclared (`declare` false). */
  const restore = (version: Record<string, string>, segments: readonly OriginSegment[], { declare = true, blocks = version } = {}) => {
    // The way restore-editor.ts puts a saved version back: the stored document, its ids kept, as a new edit.
    const doc = {
      schemaVersion: 4 as const, sources: [],
      nodes: Object.entries(version).map(([id, text]) => ({ type: "paragraph" as const, id, children: text === "" ? [] : [{ type: "text" as const, text, marks: [] }] })),
    };
    const view = {
      state: e.state,
      dispatch: (tr: Transaction) => e.view.dispatch(declare ? asRestore(asAppChange(tr), { blocks: new Map(Object.entries(blocks)), segments }) : tr),
    };
    // The replacement validates the document itself; `ok` proves it took this one.
    expect(replaceWithStoredDocumentV4(view, doc as unknown as Parameters<typeof replaceWithStoredDocumentV4>[1], { asEdit: true }).ok).toBe(true);
  };
  const confirmed = () => {
    const out = new Map<string, string>();
    e.state.doc.descendants((node) => { if (node.isTextblock) out.set(node.attrs.nodeId, node.textContent); return !node.isTextblock; });
    return out;
  };
  /** Every kept range as [block, text, kind], read through the segments a confirmed revision would be sent with. */
  const kinds = (): [string, string, SegmentKind][] => {
    const texts = confirmed();
    return tracker.segmentsFor(texts).map((s) => [s.blockId, Array.from(texts.get(s.blockId) ?? "").slice(s.start, s.end).join(""), s.kind]);
  };
  /** Text typed by the student at `at` (the kind the editor gives a keyed insert, as in carry.test.ts). */
  const type = (at: number, text: string) => { next = "typed"; e.view.dispatch(e.state.tr.insertText(text, at)); };
  return { e, restore, kinds, type };
}

const range = (blockId: string, start: number, end: number, kind: SegmentKind): OriginSegment => ({ blockId, start, end, kind });

describe("ORIG-VRACANJE-WEB: a restore brings back the restored version's ranges", () => {
  it("the restored text takes the version's kinds; text between them keeps none, as in that version", () => {
    const s = sheet();
    s.restore({ [A]: "Moje riječi. Tuđe riječi.", [B]: "Uvezeno." },
      [range(A, 0, 12, "typed"), range(A, 13, 25, "pasted_unknown"), range(B, 0, 8, "imported_file")]);
    expect(s.kinds()).toEqual([[A, "Moje riječi.", "typed"], [A, "Tuđe riječi.", "pasted_unknown"], [B, "Uvezeno.", "imported_file"]]);
  });

  it("the real restore path (restore-editor.ts applyRestoredDocument) declares the restore with the version's ranges", () => {
    const s = sheet();
    const doc = { schemaVersion: 4, sources: [], nodes: [
      { type: "paragraph", id: A, children: [{ type: "text", text: "Moje riječi. Tuđe riječi.", marks: [] }] },
      { type: "paragraph", id: B, children: [{ type: "text", text: "Bez raspona.", marks: [] }] },
    ] } as unknown as Parameters<typeof applyRestoredDocument>[1];
    expect(applyRestoredDocument(s.e, doc, [range(A, 0, 12, "typed"), range(A, 13, 25, "pasted_unknown")])).toBe(true);
    expect(s.kinds()).toEqual([[A, "Moje riječi.", "typed"], [A, "Tuđe riječi.", "pasted_unknown"]]);
  });

  it("a version with no range at all comes back unknown_input, never without a kind", () => {
    const s = sheet();
    s.restore({ [A]: "Stari tekst.", [B]: "Drugi odlomak." }, []);
    expect(s.kinds()).toEqual([[A, "Stari tekst.", "unknown_input"], [B, "Drugi odlomak.", "unknown_input"]]);
  });

  it("a block whose text is not that version's is unknown_input; the other block keeps its kinds", () => {
    const s = sheet();
    // The ranges were kept for "Stari tekst." but the block put back says something else: they name nothing there.
    s.restore({ [A]: "Podmetnut tekst.", [B]: "Moje." }, [range(A, 0, 12, "typed"), range(B, 0, 5, "typed")],
      { blocks: { [A]: "Stari tekst.", [B]: "Moje." } });
    expect(s.kinds()).toEqual([[A, "Podmetnut tekst.", "unknown_input"], [B, "Moje.", "typed"]]);
  });

  it("a range past the end of its block, or empty or reversed, makes the whole block unknown_input", () => {
    for (const bad of [range(A, 0, 99, "typed"), range(A, 5, 5, "typed"), range(A, 6, 2, "typed"), range(A, -1, 3, "typed")]) {
      const s = sheet();
      s.restore({ [A]: "Kratko.", [B]: "Moje." }, [range(A, 0, 3, "typed"), bad, range(B, 0, 5, "typed")]);
      expect(s.kinds()).toEqual([[A, "Kratko.", "unknown_input"], [B, "Moje.", "typed"]]);
      editor?.destroy(); editor = null;
    }
  });

  it("a range naming a block the version does not have gives no kind to anything", () => {
    const s = sheet();
    s.restore({ [A]: "Moje." }, [range(A, 0, 5, "typed"), range(C, 0, 5, "assistant_inserted")]);
    expect(s.kinds()).toEqual([[A, "Moje.", "typed"]]);
  });

  it("typing after the restore is typed; the restored kinds stay where they were", () => {
    const s = sheet();
    s.restore({ [A]: "Tuđe." }, [range(A, 0, 5, "pasted_unknown")]);
    s.type(1, "Moje ");
    expect(s.kinds()).toEqual([[A, "Moje ", "typed"], [A, "Tuđe.", "pasted_unknown"]]);
  });

  it("control: the same replacement undeclared takes none of the version's ranges", () => {
    // Only restore-editor.ts puts a stored version back as an edit, and it always declares it (asRestore).
    const s = sheet();
    s.restore({ [A]: "Moje riječi." }, [range(A, 0, 12, "typed")], { declare: false });
    expect(s.kinds().filter(([, , kind]) => kind === "typed")).toEqual([]);
  });
});
