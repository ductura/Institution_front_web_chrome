// @vitest-environment node
import { Editor } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import { Fragment, Slice, type Node as PmNode, type Schema } from "@tiptap/pm/model";
import { TextSelection, type Transaction } from "@tiptap/pm/state";
import { describe, expect, it } from "vitest";

import { EDIT_STEP_FORMAT_V4, EDIT_STEP_FORMAT_V5, parseEditSteps } from "../document/document/edit-step";
import { revisionZeroDocumentV4, revisionZeroDocumentV5 } from "../document/document/revision-zero";
import { replayEvidenceSegmentsV2 } from "../document/forensics/evidence-replay-v2";
import type { JcsJsonValue } from "../document/forensics/jcs";
import { createBrowserAcademicReplayer } from "../document/forensics/replay/edit-steps-versioned-browser-replayer";
import { changeOf, EvidenceRecorder } from "./capture";
import { V4_CORE_EXTENSIONS } from "./extensions-v4";
import { canonicalToTiptapV4, canonicalToTiptapV5 } from "./interop-v4";
import { createEditorExtensionsV4, createEditorExtensionsV5 } from "./schema";

/**
 * Changes over a heading and a block that holds what a heading cannot (a footnote, a citation, a cross-reference, a
 * formula in the line), with Undo and Redo. Invented text only.
 */

const VERSIONS = [
  {
    version: 4, format: EDIT_STEP_FORMAT_V4, zero: revisionZeroDocumentV4(),
    content: canonicalToTiptapV4(revisionZeroDocumentV4()), extensions: createEditorExtensionsV4,
  },
  {
    version: 5, format: EDIT_STEP_FORMAT_V5, zero: revisionZeroDocumentV5(),
    content: canonicalToTiptapV5(revisionZeroDocumentV5()), extensions: createEditorExtensionsV5,
  },
] as const;

const context = {
  documentId: "rad-ogledni", sessionId: "sesija-ogledna", segmentId: "segment-ogledni",
  evidenceProfileId: "profil-ogledni", sequenceFrom: 1, predecessorSegmentHash: null,
};

const SOURCE = {
  id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", type: "book", title: "Ogledna knjiga", year: 2021,
  authors: [{ kind: "person", family: "Ogledna", given: "Ana" }], place: "Zagreb", publisher: "Ogledna naklada",
};

/** Every inline node a heading does not take. */
const ATOMS: Record<string, (schema: Schema) => PmNode> = {
  footnote: (schema) => schema.nodes.footnote!.create({ text: "Ogledna bilješka." }),
  citation: (schema) => schema.nodes.citation!.create({ sourceId: SOURCE.id }),
  crossReference: (schema) => schema.nodes.crossReference!.create({ targetId: "aaaaaaaa-0000-4000-8000-000000000001" }),
  inlineFormula: (schema) => schema.nodes.inlineFormula!.create({ tex: "a+b" }),
};

/** A block to write: its kind, and its content as text and names of `ATOMS`. */
type Block = [kind: string, ...content: string[]];

type Bench = {
  editor: Editor;
  send(tr: Transaction): void;
  select(from: number, to: number): void;
  paste(...blocks: Block[]): void;
  undo(): void;
  redo(): void;
};

describe.each(VERSIONS)("A heading and a block with an atom in the line, v$version", ({ version, format, zero, content, extensions }) => {
  /** Writes `blocks`, then `edit`; every change must be recorded and replay to the editor's document. */
  async function record(blocks: readonly Block[], edit: (t: Bench) => void, label = "") {
    const editor = new Editor({ element: null, extensions: extensions(), enableCoreExtensions: V4_CORE_EXTENSIONS, content: content as object });
    editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
    const recorder = new EvidenceRecorder(100, version, undefined, undefined, null);
    let at = 0;
    let changes = 0;
    editor.on("transaction", ({ transaction, appendedTransactions }) => {
      const all: Transaction[] = [transaction, ...appendedTransactions];
      if (all.some((tr) => tr.docChanged)) {
        const change = changeOf(all, "editor", at);
        recorder.record(change);
        if (!change.docs[0]!.eq(change.after)) changes += 1;
      }
      at += 200;
    });
    const { schema } = editor;
    const send = (tr: Transaction) => {
      editor.view.dispatch(tr);
      editor.view.dispatch(closeHistory(editor.state.tr));
    };
    const inline = (items: readonly string[]) => items.map((item) => ATOMS[item]?.(schema) ?? schema.text(item));
    const command = (name: "undo" | "redo") => () => {
      editor.commands[name]();
      editor.view.dispatch(closeHistory(editor.state.tr));
    };

    send(editor.state.tr.setDocAttribute("sources", [SOURCE]));
    blocks.forEach(([kind, ...items], index) => {
      const end = editor.state.doc.content.size - 1;
      if (index > 0) send(editor.state.tr.split(end, 1, [{ type: schema.nodes.paragraph! }]));
      const start = editor.state.doc.content.size - 1;
      if (kind !== "paragraph") send(editor.state.tr.setBlockType(start, start, schema.nodes[kind]!));
      if (items.length > 0) send(editor.state.tr.insert(start, inline(items)));
    });
    edit({
      editor, send, undo: command("undo"), redo: command("redo"),
      select: (from, to) => {
        const { doc } = editor.state;
        send(editor.state.tr.setSelection(TextSelection.between(doc.resolve(from), doc.resolve(to))));
      },
      paste: (...pasted) => {
        const nodes = pasted.map(([kind, ...items]) => schema.nodes[kind]!.create(null, inline(items)));
        send(editor.state.tr.replaceSelection(new Slice(Fragment.from(nodes), 1, 1)).setMeta("uiEvent", "paste"));
      },
    });
    // Writing goes on, and is recorded too.
    send(editor.state.tr.insertText("Još ", 1));

    recorder.close();
    const built = await recorder.takeSegment(context);
    expect(built?.eventCount, label).toBe(changes);
    const { segment, document } = built!;
    editor.destroy();
    for (const event of segment.events) expect(parseEditSteps(format, event.steps), label).toMatchObject({ ok: true });
    const replayed = await replayEvidenceSegmentsV2(zero as unknown as JcsJsonValue, [segment], createBrowserAcademicReplayer(version));
    expect(replayed, label).toEqual({
      ok: true, canonicalDocument: new TextDecoder().decode(document), documentSha256: segment.finalDocumentHash,
    });
  }

  /** `change` over the selection, then Undo, Redo and Undo, each checked against the editor's document. */
  const thereAndBack = (from: number, to: number, change: (t: Bench) => void) => (t: Bench) => {
    const before = t.editor.state.doc;
    t.select(from, to);
    change(t);
    const after = t.editor.state.doc;
    expect(after.eq(before)).toBe(false);
    t.undo();
    expect(t.editor.state.doc.toJSON()).toEqual(before.toJSON());
    t.redo();
    expect(t.editor.state.doc.toJSON()).toEqual(after.toJSON());
    t.undo();
    expect(t.editor.state.doc.toJSON()).toEqual(before.toJSON());
  };

  const CHANGES: [name: string, change: (t: Bench) => void][] = [
    ["typed over", ({ editor, send }) => send(editor.state.tr.insertText("Q"))],
    ["removed", ({ editor, send }) => send(editor.state.tr.deleteSelection())],
    ["pasted over with text", ({ paste }) => paste(["paragraph", "Zalijepljeno"])],
    ["pasted over with an atom", ({ paste }) => paste(["paragraph", "Zali", "footnote", "jepljeno"])],
    ["pasted over with two paragraphs", ({ paste }) => paste(["paragraph", "Prvi", "footnote"], ["paragraph", "drugi", "citation"])],
    ["pasted over with a heading and a paragraph", ({ paste }) => paste(["heading", "Novi"], ["paragraph", "te", "footnote", "kst"])],
  ];

  describe.each(Object.keys(ATOMS))("%s", (atom) => {
    it.each(CHANGES)("the whole heading and the start of the paragraph, %s", async (_name, change) => {
      await record([["heading", "Nas"], ["paragraph", "Vrra", atom, "."]], thereAndBack(1, 11, change));
    });
    it.each(CHANGES)("the same behind another paragraph, %s", async (_name, change) => {
      await record([["paragraph", "Uvod"], ["heading", "Nas"], ["paragraph", "Vrra", atom, "."]], thereAndBack(7, 17, change));
    });
    it.each(CHANGES)("a paragraph and the start of the heading below it, %s", async (_name, change) => {
      await record([["paragraph", "Vr", atom, "ra"], ["heading", "Naslov"]], thereAndBack(1, 10, change));
    });
  });

  it("selections anywhere over headings and blocks with atoms, from a fixed seed", async () => {
    // mulberry32: the same cases everywhere.
    let state = 20_261_227;
    const next = () => {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = Math.imul(state ^ (state >>> 15), state | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
    };
    const int = (n: number) => Math.floor(next() * n);
    const pick = <T,>(list: readonly T[]) => list[int(list.length)]!;
    const atoms = Object.keys(ATOMS);
    const block = (kind: string): Block => (kind === "heading" || kind === "codeBlock"
      ? [kind, pick(["Nas", "Naslov", "N"])] : [kind, pick(["Vrra", "V"]), pick(atoms), pick([".", " dalje"])]);
    const failed: string[] = [];
    for (let run = 0; run < 120; run += 1) {
      const kinds = ["heading", "paragraph"];
      while (kinds.length < 4 && next() < 0.6) kinds.splice(int(kinds.length + 1), 0, pick(["heading", "paragraph", "bulletItem", "quote", "codeBlock"]));
      const blocks = kinds.map(block);
      const trace: string[] = [];
      await record(blocks, (t) => {
        for (let action = 0; action < 6; action += 1) {
          const size = t.editor.state.doc.content.size;
          const [from, to] = [1 + int(size - 1), 1 + int(size - 1)].sort((a, b) => a - b);
          const [name, change] = pick(CHANGES);
          trace.push(`${from}-${to} ${name}`);
          t.select(from!, to!);
          change(t);
          for (const back of ["undo", "redo", "undo"] as const) if (next() < 0.7) { trace.push(back); t[back](); }
        }
      }, `run ${run}`).catch((error: Error) => failed.push(`run ${run} ${JSON.stringify(blocks)} ${trace.join(", ")}: ${error.message.slice(0, 160)}`));
    }
    expect(failed).toEqual([]);
  });
});
