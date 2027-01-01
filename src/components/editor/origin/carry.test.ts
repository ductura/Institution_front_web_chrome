// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { closeHistory, redo, undo, undoDepth } from "@tiptap/pm/history";
import { Schema } from "@tiptap/pm/model";
import { EditorState, TextSelection, type Transaction } from "@tiptap/pm/state";
import { afterEach, describe, expect, it } from "vitest";

import { NO_OBSERVATION, sourceOfChange } from "@/editor";
import type { OriginSegment, SegmentKind } from "@/client/origin-segments";

import { V4_CORE_EXTENSIONS } from "../../../../packages/editor-core/src/editor/extensions-v4";
import { createEditorExtensionsV4 } from "../../../../packages/editor-core/src/editor/schema";
import { duplicateBlocksInEditor, moveChapterInEditor, moveParagraphInEditor, moveSentenceInEditor, removeBlocksInEditor } from "../../../../packages/editor-core/src/outline/index";
import { insertVariant } from "../../../../packages/app/src/host/editor/insert-blocks/insert-blocks-model";
import { addParagraphVariant, keepParagraphVariant, quoteToParagraph } from "../../../../packages/app/src/host/editor/toolbar/paragraph-tools";
import { planConversion, type ConvertTarget } from "../../../../packages/editor-core/src/editor/convert-block";
import { sortBlocks } from "../../../../packages/editor-core/src/outline/sort-blocks";
import { asMovedText } from "../../../../packages/editor-core/src/editor/moved-text";
import { workPartsMessages } from "../parts/messages.hr";
import { writeWorkParts } from "../parts/work-parts-document";
import { convertBlock } from "../toolbar-menu";
import { asCarry, originOfChange, OriginTracker } from "./origin-tracker";

/**
 * ORIG-PREMJESTI-WEB: text the application moves, copies or rebuilds on the student's click keeps the kinds it had,
 * including kinds that are only in the server's ranges of an earlier session, and is never left without a kind.
 * Invented text and ids only.
 */

const A = "aaaaaaaa-0000-4000-8000-aaaaaaaaaaaa";
const B = "bbbbbbbb-0000-4000-8000-bbbbbbbbbbbb";

let editor: Editor | null = null;
afterEach(() => { editor?.destroy(); editor = null; });

function sheet(blocks: Record<string, string> = { [A]: "Uvod. ", [B]: "Kraj." }) {
  editor = new Editor({
    element: document.createElement("div"), enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: createEditorExtensionsV4(),
    content: { type: "doc", content: Object.entries(blocks).map(([nodeId, text]) => ({ type: "paragraph", attrs: { nodeId }, content: text ? [{ type: "text", text }] : [] })) },
  });
  const e = editor;
  const tracker = new OriginTracker();
  /** The kind the next change takes; null: from its evidence source, as the editor decides it. */
  let next: SegmentKind | null | undefined;
  e.on("transaction", ({ transaction, appendedTransactions }: { transaction: Transaction; appendedTransactions: Transaction[] }) => {
    const all = [transaction, ...appendedTransactions];
    if (!all.some((tr) => tr.docChanged)) return;
    tracker.apply(all, next !== undefined ? next : originOfChange(all, sourceOfChange(all, NO_OBSERVATION)), undoDepth(e.state));
    next = undefined;
  });
  const endOf = (index: number) => { let at = 0; e.state.doc.forEach((node, pos, i) => { if (i === index) at = pos + node.nodeSize - 1; }); return at; };
  /** Text put in as if pasted, typed... (the kind given), at `at`. */
  const put = (at: number, text: string, kind: SegmentKind) => { next = kind; e.view.dispatch(e.state.tr.insertText(text, at)); };
  const select = (from: number, to = from) => e.view.dispatch(e.state.tr.setSelection(TextSelection.create(e.state.doc, from, to)));
  /** Every block's kinds as [text, kind], read through the segments a confirmed revision would be sent with. */
  const kinds = (segments = tracker.segmentsFor(confirmed())) => readable(e, segments);
  const confirmed = () => {
    const out = new Map<string, string>();
    e.state.doc.descendants((node) => { if (node.isTextblock && typeof node.attrs.nodeId === "string") out.set(node.attrs.nodeId, node.textContent); return !node.isTextblock; });
    return out;
  };
  // Unmounted checks read the editor as writable (as in toolbar-menu.test.ts).
  Object.defineProperty(e, "isEditable", { get: () => true, configurable: true });
  /** The next change takes `kind`, whatever kind the change itself would take. */
  const force = (kind: SegmentKind | null) => { next = kind; };
  return { e, tracker, endOf, put, select, kinds, confirmed, force };
}

function readable(e: Editor, segments: readonly OriginSegment[]): [string, SegmentKind][] {
  const texts = new Map<string, string>();
  e.state.doc.descendants((node) => { if (node.isTextblock) texts.set(node.attrs.nodeId, node.textContent); return !node.isTextblock; });
  return segments.map((s) => [Array.from(texts.get(s.blockId) ?? "").slice(s.start, s.end).join(""), s.kind]);
}

/** A sheet whose first block holds pasted text with typed text inside it: "Uvod. Tuđe[moje]tuđe". */
function mixed() {
  const s = sheet();
  s.put(s.endOf(0), "Tuđetuđe", "pasted_unknown");
  s.put(s.endOf(0) - 4, "moje", "typed");
  expect(s.kinds()).toEqual([["Tuđe", "pasted_unknown"], ["moje", "typed"], ["tuđe", "pasted_unknown"]]);
  return s;
}

describe("ORIG-PREMJESTI-WEB: kinds go with the text the application moves", () => {
  it("control: the same move undeclared marks the moved text unknown_input", () => {
    const s = mixed();
    const from = 1 + "Uvod. ".length;
    const to = from + "Tuđemojetuđe".length;
    s.e.view.dispatch(s.e.state.tr.delete(from, to).insertText("Tuđemojetuđe", s.endOf(1) - (to - from)));
    expect(s.kinds()).toEqual([["Tuđemojetuđe", "unknown_input"]]);
  });

  it("a declared move keeps pasted, typed and the boundary between them", () => {
    const s = mixed();
    const from = 1 + "Uvod. ".length;
    const to = from + "Tuđemojetuđe".length;
    const tr = s.e.state.tr.delete(from, to);
    const at = s.endOf(1) - (to - from);
    tr.insertText("Tuđemojetuđe", at);
    s.e.view.dispatch(asCarry(tr, [{ from, to, at }]));
    expect(s.kinds()).toEqual([["Tuđe", "pasted_unknown"], ["moje", "typed"], ["tuđe", "pasted_unknown"]]);
    expect(s.e.state.doc.child(1).textContent).toBe("Kraj.Tuđemojetuđe");
  });

  it("text with no kind stays without one, and text the move adds keeps none", () => {
    const s = sheet();
    const tr = s.e.state.tr.insertText("„Uvod. ”", s.endOf(1));
    s.e.view.dispatch(asCarry(tr, [{ from: 1, to: 1 + "Uvod. ".length, at: s.endOf(1) + 1 }]));
    expect(s.kinds()).toEqual([]);
  });

  it("a declared carry that does not fit its documents leaves what came in unknown_input", () => {
    const s = mixed();
    const tr = s.e.state.tr.insertText("Novo", s.endOf(1));
    s.e.view.dispatch(asCarry(tr, [{ from: 1, to: 5, at: 10_000 }]));
    expect(s.kinds()).toContainEqual(["Novo", "unknown_input"]);
  });

  it("the carried kinds win over the kind the change itself takes", () => {
    const s = mixed();
    s.select(1 + "Uvod. ".length, 1 + "Uvod. ".length + "Tuđemojetuđe".length);
    s.force("typed");
    expect(convertBlock(s.e as never, "quote")).toBe(true);
    expect(s.kinds()).toEqual([["Tuđe", "pasted_unknown"], ["moje", "typed"], ["tuđe", "pasted_unknown"]]);
  });

  it("a selection with its own quotation marks moves without them and keeps its kinds", () => {
    const s = sheet({ [A]: "Uvod. " });
    s.put(s.endOf(0), "„Navod.”", "pasted_unknown");
    s.select(7, s.endOf(0));
    expect(convertBlock(s.e as never, "quote")).toBe(true);
    expect(s.e.state.doc.child(1).textContent).toBe("Navod.");
    expect(s.kinds()).toEqual([["Navod.", "pasted_unknown"]]);
  });

  it("a declared carry whose text differs at the target is unknown_input, never without a kind", () => {
    const s = mixed();
    const tr = s.e.state.tr.insertText("Nešto drugo.", s.endOf(1));
    s.e.view.dispatch(asCarry(tr, [{ from: 7, to: 7 + "Nešto drugo.".length, at: s.endOf(1) }]));
    expect(s.kinds()).toContainEqual(["Nešto drugo.", "unknown_input"]);
  });
});

describe("ORIG-PREMJESTI-WEB: kinds that are only in the server's ranges", () => {
  const stored = (text: string): OriginSegment[] => [{ blockId: A, start: 0, end: Array.from(text).length, kind: "pasted_known" }];

  const copyFirstToSecond = (s: ReturnType<typeof sheet>) => {
    const tr = s.e.state.tr.insertText("Uvod. ", s.endOf(1));
    s.e.view.dispatch(asCarry(tr, [{ from: 1, to: 1 + "Uvod. ".length, at: s.endOf(1) }]));
  };

  it("a seed there before the copy goes with it", () => {
    const s = sheet();
    s.tracker.seedWith(new Map([[A, "Uvod. "], [B, "Kraj."]]), stored("Uvod. "));
    copyFirstToSecond(s);
    expect(s.kinds()).toEqual([["Uvod. ", "pasted_known"], ["Uvod. ", "pasted_known"]]);
  });

  it("a seed that arrives after the copy goes with it too", () => {
    const s = sheet();
    copyFirstToSecond(s);
    s.tracker.seedWith(new Map([[A, "Uvod. "], [B, "Kraj."]]), stored("Uvod. "));
    expect(s.kinds()).toEqual([["Uvod. ", "pasted_known"], ["Uvod. ", "pasted_known"]]);
  });

  it("a revision confirmed before the copy is sent without it", () => {
    const s = sheet();
    s.put(s.endOf(1), "!", "typed");
    const frozen = s.tracker.freeze();
    const before = s.confirmed();
    copyFirstToSecond(s);
    s.tracker.seedWith(new Map([[A, "Uvod. "], [B, "Kraj."]]), stored("Uvod. "));
    const sent = s.tracker.segmentsFrom(frozen, before);
    expect(sent.filter((x) => x.blockId === B)).toEqual([{ blockId: B, start: 5, end: 6, kind: "typed" }]);
  });
});

describe("ORIG-PREMJESTI-WEB: server ranges through the editor's own moves", () => {
  const blocks = { [A]: "Uvod. Navod.", [B]: "Kraj." };
  const seedOf = (s: ReturnType<typeof sheet>) => s.tracker.seedWith(new Map(Object.entries(blocks)), [{ blockId: A, start: 6, end: 12, kind: "pasted_known" }]);
  const quoteTail = (s: ReturnType<typeof sheet>) => {
    s.select(7, s.endOf(0));
    expect(convertBlock(s.e as never, "quote")).toBe(true);
    expect(s.e.state.doc.child(1).type.name).toBe("quote");
  };

  for (const late of [false, true]) {
    const when = late ? "arriving after" : "there before";
    it(`a move into a quote takes the seed's kinds along (seed ${when})`, () => {
      const s = sheet(blocks);
      if (!late) seedOf(s);
      quoteTail(s);
      if (late) seedOf(s);
      expect(s.kinds()).toEqual([["Navod.", "pasted_known"]]);
    });

    it(`a quote rebuilt as a paragraph keeps the seed's kinds (seed ${when})`, () => {
      const s = sheet(blocks);
      if (!late) seedOf(s);
      quoteTail(s);
      s.select(s.endOf(1) - 1);
      expect(quoteToParagraph(s.e)).toBe(true);
      if (late) seedOf(s);
      expect(s.kinds()).toEqual([["Navod.", "pasted_known"]]);
    });

    it(`typing inside seeded text keeps its own kind through the move (seed ${when})`, () => {
      const s = sheet(blocks);
      if (!late) seedOf(s);
      s.put(9, "X", "typed");
      quoteTail(s);
      if (late) seedOf(s);
      expect(s.kinds()).toEqual([["Na", "pasted_known"], ["X", "typed"], ["vod.", "pasted_known"]]);
    });
  }
});

describe("ORIG-PREMJESTI-WEB: what is not a carry", () => {
  it("a work part written in its dialog is text from a form, not a carry: unknown_input (pinned)", () => {
    const schema = new Schema({ nodes: {
      doc: { content: "block+" }, heading: { group: "block", content: "text*", attrs: { level: { default: 2 } } },
      paragraph: { group: "block", content: "text*" }, text: {},
    } });
    const doc = schema.node("doc", null, [schema.node("heading", { level: 2 }, schema.text("Ogledno poglavlje")), schema.node("paragraph", null, schema.text("Ogledna građa."))]);
    const tr = EditorState.create({ doc }).tr;
    const off = { enabled: false, text: "" };
    expect(writeWorkParts(tr, { declaration: off, acknowledgments: { enabled: true, text: "Ogledna zahvala." }, biography: off } as never)).toBe(true);
    expect(tr.doc.textContent).toContain(workPartsMessages.acknowledgments);
    expect(originOfChange([tr], sourceOfChange([tr], NO_OBSERVATION))).toBe("unknown_input");
  });
});

describe("ORIG-PREMJESTI-WEB: the editor's own moves, copies and rebuilds", () => {
  const body = "Tuđemojetuđe";

  it("a part of a paragraph into a quote (toolbar menu) keeps the kinds of every part", () => {
    const s = mixed();
    s.select(1 + "Uvod. ".length + 2, 1 + "Uvod. ".length + 6);
    expect(convertBlock(s.e as never, "quote")).toBe(true);
    expect(s.e.state.doc.childCount).toBe(4);
    expect(s.kinds()).toEqual([["Tu", "pasted_unknown"], ["đe", "pasted_unknown"], ["mo", "typed"], ["je", "typed"], ["tuđe", "pasted_unknown"]]);
  });

  it("a selection into a quote (student toolbar) takes its kinds into the quote", () => {
    const s = mixed();
    s.select(1 + "Uvod. ".length, 1 + "Uvod. ".length + body.length);
    expect(convertBlock(s.e as never, "quote")).toBe(true);
    expect(s.e.state.doc.child(1).type.name).toBe("quote");
    expect(s.kinds()).toEqual([["Tuđe", "pasted_unknown"], ["moje", "typed"], ["tuđe", "pasted_unknown"]]);
  });

  it("a quote back into a paragraph keeps its kinds, and the new quotation marks keep none", () => {
    const s = mixed();
    s.select(1 + "Uvod. ".length, 1 + "Uvod. ".length + body.length);
    expect(convertBlock(s.e as never, "quote")).toBe(true);
    s.select(s.endOf(1) - 1);
    expect(quoteToParagraph(s.e)).toBe(true);
    expect(s.e.state.doc.child(1).textContent).toBe(`„${body}”`);
    expect(s.kinds()).toEqual([["Tuđe", "pasted_unknown"], ["moje", "typed"], ["tuđe", "pasted_unknown"]]);
  });

  it("a variant of a paragraph (student toolbar and Umetni) copies the kinds of the original", () => {
    for (const add of [addParagraphVariant, (e: Editor) => insertVariant(e, () => "grupa")]) {
      const s = mixed();
      s.select(3);
      expect(add(s.e)).toBe(true);
      const once: [string, SegmentKind][] = [["Tuđe", "pasted_unknown"], ["moje", "typed"], ["tuđe", "pasted_unknown"]];
      expect(s.kinds()).toEqual([...once, ...once]);
      editor?.destroy();
      editor = null;
    }
  });

  it("R-111: a variant of several selected paragraphs keeps each one's kinds and is kept or dropped per paragraph", () => {
    const s = sheet();
    s.put(1, "Pisano. ", "typed");
    s.put(s.endOf(1), " Uneseno.", "pasted_unknown");
    const before = s.kinds();
    s.select(3, s.endOf(1) - 1);
    expect(addParagraphVariant(s.e)).toBe(true);
    const blocks = () => { const out: [string, unknown][] = []; s.e.state.doc.forEach((n) => out.push([n.textContent, n.attrs.variantGroup])); return out; };
    const [first, second] = ["Pisano. Uvod. ", "Kraj. Uneseno."];
    expect(blocks().map(([text]) => text)).toEqual([first, first, second, second]);
    const groups = blocks().map(([, group]) => group);
    expect([groups[0] === groups[1], groups[2] === groups[3], groups[1] === groups[2]]).toEqual([true, true, false]);
    const half = before.length;
    expect(s.kinds()).toHaveLength(half * 2);
    expect(s.kinds().filter(([text]) => text === " Uneseno.")).toEqual([[" Uneseno.", "pasted_unknown"], [" Uneseno.", "pasted_unknown"]]);
    // Keeping the second version of the first paragraph leaves the other pair open.
    s.select(s.e.state.doc.child(0).nodeSize + 1);
    expect(keepParagraphVariant(s.e)).toBe(true);
    expect(blocks().map(([text]) => text)).toEqual([first, second, second]);
    expect(blocks()[0]![1]).toBeNull();
    expect(blocks()[1]![1]).toBe(groups[2]);
  });

  it("R-111: no variant when the selection also covers a block that is not a paragraph", () => {
    const s = sheet();
    s.e.view.dispatch(s.e.state.tr.setNodeMarkup(0, s.e.schema.nodes.heading, { nodeId: A, level: 1 }));
    s.select(2, s.endOf(1) - 1);
    const before = s.e.getJSON();
    expect(addParagraphVariant(s.e)).toBe(false);
    expect(s.e.getJSON()).toEqual(before);
  });
});

describe("ED-POB-81: what the author moves on the sheet stays the author's text", () => {
  const parts: [string, SegmentKind][] = [["Tuđe", "pasted_unknown"], ["moje", "typed"], ["tuđe", "pasted_unknown"]];

  it("a paragraph moved down and up again keeps its kinds", () => {
    const s = mixed();
    s.select(3);
    expect(moveParagraphInEditor(s.e, "down")).toBe(true);
    expect(s.e.state.doc.child(1).textContent).toBe("Uvod. Tuđemojetuđe");
    expect(s.kinds()).toEqual(parts);
    expect(moveParagraphInEditor(s.e, "up")).toBe(true);
    expect(s.kinds()).toEqual(parts);
  });

  it("a chapter moved with its text keeps their kinds", () => {
    const s = mixed();
    s.e.view.dispatch(s.e.state.tr.setNodeMarkup(0, s.e.schema.nodes.heading!, { nodeId: A, level: 2 }));
    s.e.view.dispatch(s.e.state.tr.setNodeMarkup(s.e.state.doc.child(0).nodeSize, s.e.schema.nodes.heading!, { nodeId: B, level: 2 }));
    s.select(3);
    expect(moveChapterInEditor(s.e, "down")).toBe(true);
    expect(s.e.state.doc.child(1).textContent).toBe("Uvod. Tuđemojetuđe");
    expect(s.kinds()).toEqual(parts);
  });

  it("two sentences that change places keep each its own kinds, also with a seed that arrives later", () => {
    const s = sheet({ [A]: "Prva rečenica. Druga rečenica.", [B]: "Kraj." });
    s.put(1, "Moja ", "typed");
    s.select(3);
    expect(moveSentenceInEditor(s.e, "down")).toBe(true);
    expect(s.e.state.doc.child(0).textContent).toBe("Druga rečenica. Moja Prva rečenica.");
    s.tracker.seedWith(new Map([[A, "Prva rečenica. Druga rečenica."]]), [
      { blockId: A, start: 0, end: 4, kind: "typed" }, { blockId: A, start: 15, end: 20, kind: "pasted_unknown" },
    ]);
    expect(s.kinds()).toEqual([["Druga", "pasted_unknown"], ["Moja Prva", "typed"]]);
  });

  it("a paragraph moved before the seed arrives still takes the seed's kinds", () => {
    const s = sheet();
    s.select(3);
    expect(moveParagraphInEditor(s.e, "down")).toBe(true);
    s.tracker.seedWith(new Map([[A, "Uvod. "]]), [{ blockId: A, start: 0, end: 4, kind: "typed" }]);
    expect(s.kinds()).toEqual([["Uvod", "typed"]]);
  });

  it("a duplicated paragraph copies the kinds of the original", () => {
    const s = mixed();
    s.select(3);
    expect(duplicateBlocksInEditor(s.e)).toBe(true);
    expect(s.kinds()).toEqual([...parts, ...parts]);
  });
});

describe("ED-POB-81: undo and redo bring text back with the kinds it had", () => {
  const parts: [string, SegmentKind][] = [["Tuđe", "pasted_unknown"], ["moje", "typed"], ["tuđe", "pasted_unknown"]];
  const undoIn = (s: ReturnType<typeof sheet>) => { expect(undo(s.e.state, s.e.view.dispatch)).toBe(true); };
  const redoIn = (s: ReturnType<typeof sheet>) => { expect(redo(s.e.state, s.e.view.dispatch)).toBe(true); };
  /** What follows is an event of its own in the history, as after a pause. */
  const pause = (s: ReturnType<typeof sheet>) => s.e.view.dispatch(closeHistory(s.e.state.tr));

  it("a sorted selection keeps the origin of the moved text on undo and redo", () => {
    const s = sheet({ [A]: "Žir.", [B]: "Brod." });
    s.put(s.endOf(1), " Tuđe", "pasted_unknown");
    s.put(s.endOf(1), " moje", "typed");
    const previous = s.kinds();
    expect(previous).toEqual([[" Tuđe", "pasted_unknown"], [" moje", "typed"]]);
    s.select(1, s.endOf(1));
    expect(sortBlocks(s.e, false)).toBe(true);
    expect(s.e.state.doc.child(0).attrs.nodeId).toBe(B);
    expect(s.kinds()).toEqual(previous);
    undoIn(s);
    expect(s.e.state.doc.child(1).attrs.nodeId).toBe(B);
    expect(s.kinds()).toEqual(previous);
    redoIn(s);
    expect(s.e.state.doc.child(0).attrs.nodeId).toBe(B);
    expect(s.kinds()).toEqual(previous);
  });

  it("a moved paragraph, back and forth", () => {
    const s = mixed();
    pause(s);
    s.select(3);
    expect(moveParagraphInEditor(s.e, "down")).toBe(true);
    for (let i = 0; i < 2; i += 1) {
      undoIn(s);
      expect(s.e.state.doc.child(0).textContent).toBe("Uvod. Tuđemojetuđe");
      expect(s.kinds()).toEqual(parts);
      redoIn(s);
      expect(s.e.state.doc.child(1).textContent).toBe("Uvod. Tuđemojetuđe");
      expect(s.kinds()).toEqual(parts);
    }
  });

  it("a duplicated paragraph, back and forth", () => {
    const s = mixed();
    pause(s);
    s.select(3);
    expect(duplicateBlocksInEditor(s.e)).toBe(true);
    undoIn(s);
    expect(s.kinds()).toEqual(parts);
    redoIn(s);
    expect(s.kinds()).toEqual([...parts, ...parts]);
  });

  it("a deleted paragraph and a deleted part of one", () => {
    const s = mixed();
    pause(s);
    s.select(3);
    expect(removeBlocksInEditor(s.e)).toBe(true);
    expect(s.kinds()).toEqual([]);
    undoIn(s);
    expect(s.kinds()).toEqual(parts);
    pause(s);
    s.e.view.dispatch(s.e.state.tr.delete(9, 13));
    undoIn(s);
    expect(s.kinds()).toEqual(parts);
  });

  it("text removed key by key and overwritten comes back whole", () => {
    const s = mixed();
    pause(s);
    for (let i = 0; i < 6; i += 1) s.e.view.dispatch(s.e.state.tr.delete(s.endOf(0) - 1, s.endOf(0)));
    s.put(s.endOf(0), "novo", "typed");
    while (s.e.state.doc.child(0).textContent !== "Uvod. Tuđemojetuđe") undoIn(s);
    expect(s.kinds()).toEqual(parts);
  });

  it("two equal sheets of different origin stay apart", () => {
    const s = sheet();
    const write = (kind: SegmentKind) => { pause(s); s.put(s.endOf(0), "isto", kind); pause(s); s.e.view.dispatch(s.e.state.tr.delete(s.endOf(0) - 4, s.endOf(0))); };
    write("pasted_unknown");
    write("typed");
    undoIn(s);
    expect(s.kinds()).toEqual([["isto", "typed"]]);
    undoIn(s);
    undoIn(s);
    expect(s.kinds()).toEqual([["isto", "pasted_unknown"]]);
    redoIn(s);
    redoIn(s);
    expect(s.kinds()).toEqual([["isto", "typed"]]);
  });

  it("another change between the cut and the insert: what is not the cut text is unknown, and undo restores all", () => {
    const s = mixed();
    pause(s);
    const { from, to } = { from: 0, to: s.e.state.doc.child(0).nodeSize };
    const moved = s.e.state.doc.slice(from, to);
    const cut = s.e.state.tr.delete(from, to);
    s.e.view.dispatch(cut);
    s.put(s.endOf(0), "!", "typed");
    const end = s.e.state.doc.content.size;
    s.e.view.dispatch(asMovedText(s.e.state.tr.insert(end, moved.content), [{ from, to, at: end }], cut));
    expect(s.kinds()).toEqual([["!", "typed"], ["Uvod. Tuđemojetuđe", "unknown_input"]]);
    while (s.e.state.doc.child(0).textContent !== "Uvod. Tuđemojetuđe") undoIn(s);
    expect(s.kinds()).toEqual(parts);
  });

  it("a change undo does not take back, elsewhere on the sheet, costs the text nothing", () => {
    for (const block of [0, 1]) {
      const s = sheet({ [A]: "Uvod. ", [B]: "Sredina. ", "cccccccc-0000-4000-8000-cccccccccccc": "Kraj." });
      s.put(s.endOf(1), "tuđe", "pasted_unknown");
      pause(s);
      s.e.view.dispatch(s.e.state.tr.delete(s.endOf(1) - 4, s.endOf(1)));
      s.e.view.dispatch(s.e.state.tr.insertText("Dodano ", s.endOf(block * 2)).setMeta("addToHistory", false));
      undoIn(s);
      expect(s.kinds()).toContainEqual(["tuđe", "pasted_unknown"]);
      editor?.destroy();
      editor = null;
    }
  });

  it("kinds that are only in the server's ranges come back too, whenever they arrive", () => {
    for (const late of [false, true]) {
      const s = sheet({ [A]: "Uvod. Navod.", [B]: "Kraj." });
      const seed = () => s.tracker.seedWith(new Map([[A, "Uvod. Navod."], [B, "Kraj."]]), [{ blockId: A, start: 6, end: 12, kind: "pasted_known" }]);
      if (!late) seed();
      s.select(3);
      expect(moveParagraphInEditor(s.e, "down")).toBe(true);
      undoIn(s);
      redoIn(s);
      undoIn(s);
      pause(s);
      expect(removeBlocksInEditor(s.e)).toBe(true);
      undoIn(s);
      if (late) seed();
      expect(s.kinds()).toEqual([["Navod.", "pasted_known"]]);
      editor?.destroy();
      editor = null;
    }
  });

  it("after more events than the history keeps, every undo it still offers is exact", () => {
    const s = mixed();
    for (let i = 0; i < 130; i += 1) { pause(s); s.put(s.endOf(1), "x", "typed"); }
    pause(s);
    s.e.view.dispatch(s.e.state.tr.delete(7, 19));
    for (let i = 0; i < 30; i += 1) { pause(s); s.put(s.endOf(1), "y", "typed"); }
    while (s.e.state.doc.child(0).textContent !== "Uvod. Tuđemojetuđe") undoIn(s);
    expect(s.kinds().slice(0, 3)).toEqual(parts);
  });

  it("a claimed undo that brings text from nowhere is unknown_input, never typed and never without a kind", () => {
    const s = sheet();
    s.force("typed");
    s.e.view.dispatch(s.e.state.tr.insertText("Tuđe", 3).setMeta("history$", { redo: false, historyState: null }));
    expect(s.kinds()).toEqual([["Tuđe", "unknown_input"]]);
  });

  it("Pretvori u (ED-POB-99): a new kind of block or a box keeps the kinds, and lines read out of a table are unknown_input", () => {
    const parts = [["Tuđe", "pasted_unknown"], ["moje", "typed"], ["tuđe", "pasted_unknown"]];
    const to = (s: ReturnType<typeof sheet>, target: ConvertTarget) => {
      const plan = planConversion(s.e.state, target, (from, end) => s.tracker.originIn(s.e.state.doc, from, end));
      if (plan.blocked !== null) throw new Error(plan.blocked);
      s.e.view.dispatch(plan.tr);
    };
    const s = mixed();
    for (const target of ["heading2", "box:definition", "quote", "box:example", "orderedItem", "paragraph"] as const) {
      s.select(target === "quote" || target === "orderedItem" ? 4 : 3);
      to(s, target);
      expect(s.kinds(), target).toEqual(parts);
    }
    s.select(3);
    const before = s.e.state.doc;
    const conversion = planConversion(s.e.state, "table", (from, end) => s.tracker.originIn(before, from, end));
    expect(conversion).toEqual({ blocked: "origin" });
    expect(s.e.state.doc).toBe(before);
    expect(s.kinds()).toEqual(parts);
    const t = sheet({ [A]: "", [B]: "Kraj." });
    t.put(1, "Grad | Broj", "typed");
    t.select(2);
    to(t, "table");
    t.e.commands.setNodeSelection(0);
    to(t, "paragraph");
    expect(t.kinds()).toEqual([["Grad | Broj", "unknown_input"]]);
    undoIn(t);
    undoIn(t);
    expect(t.kinds()).toEqual([["Grad | Broj", "typed"]]);
  });
});
