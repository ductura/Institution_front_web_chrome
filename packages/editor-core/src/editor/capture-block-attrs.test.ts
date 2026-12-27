// @vitest-environment jsdom
// ZAPIS-PORAVNANJE: blocks of different alignment, indent, level or version joined, divided, pasted and dragged in a
// v5 work. Every change is recorded alone and replayed to what the editor holds. Every value is invented.
import { Editor, type JSONContent } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import type { Node as PmNode } from "@tiptap/pm/model";
import { TextSelection, type Transaction } from "@tiptap/pm/state";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";

import { replayEvidenceSegmentsV2 } from "../document/forensics/evidence-replay-v2";
import type { JcsJsonValue } from "../document/forensics/jcs";
import { createBrowserAcademicReplayer } from "../document/forensics/replay/edit-steps-versioned-browser-replayer";
import { EvidenceRecorder, changeOf, type CapturedChange } from "./capture";
import { V4_CORE_EXTENSIONS } from "./extensions-v4";
import { canonicalToTiptapV4, canonicalToTiptapV5, tiptapToCanonicalV4, tiptapToCanonicalV5 } from "./interop-v4";
import { createEditorExtensionsV4, createEditorExtensionsV5 } from "./schema";
import { sourceOfChange, type SourceObservation } from "./source";

type Block = { type: string; text: string; [attr: string]: unknown };
type Change = { name: string; before: PmNode; after: PmNode; change: CapturedChange };

const GROUP = "99999999-9999-4999-8999-999999999999";
const id = (n: number) => `aaaaaaaa-aaaa-4aaa-8aaa-${String(n).padStart(12, "0")}`;
const p = (text: string, attrs: Record<string, unknown> = {}): Block => ({ type: "paragraph", text, ...attrs });
const h = (text: string, level = 2): Block => ({ type: "heading", text, level });
const li = (text: string, level?: number, type = "bulletItem"): Block => ({ type, text, ...(level ? { level } : {}) });

/** What the browser is taken to have said of every change: a key, and a drop for one that claims it. */
const SEEN = { keyedInput: true, clipboard: "drop" } as SourceObservation;

let editor: Editor;
let version: 4 | 5 = 5;
afterEach(() => editor?.destroy());

function open(blocks: readonly Block[], schemaVersion: 4 | 5 = 5) {
  version = schemaVersion;
  const nodes = blocks.map(({ type, text, ...attrs }, index) => {
    const own = { type, id: id(index + 1), ...attrs };
    if (type === "pageBreak") return own;
    const children = text ? [{ type: "text", text, marks: [] }] : [];
    return type === "box" ? { ...own, kind: "remark", children: [{ type: "paragraph", id: id(index + 101), children }] } : { ...own, children };
  });
  editor = new Editor({
    element: document.createElement("div"), enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: (version === 5 ? createEditorExtensionsV5 : createEditorExtensionsV4)(),
    content: (version === 5 ? canonicalToTiptapV5 : canonicalToTiptapV4)({ schemaVersion, sources: [], nodes } as never) as JSONContent,
  });
  const changes: Change[] = [];
  let name = "";
  editor.on("transaction", ({ transaction, appendedTransactions }) => {
    const all: Transaction[] = [transaction, ...appendedTransactions];
    if (all.some((tr) => tr.docChanged)) {
      changes.push({ name, before: transaction.before, after: editor.state.doc, change: changeOf(all, sourceOfChange(all, SEEN), 1000 * (changes.length + 1)) });
    }
  });
  const as = (next: string, act: () => unknown) => {
    name = next;
    editor.view.dispatch(closeHistory(editor.state.tr));
    act();
  };
  return { changes, as };
}

const canonical = (doc: PmNode): JcsJsonValue => {
  const read = (version === 5 ? tiptapToCanonicalV5 : tiptapToCanonicalV4)(doc.toJSON());
  if (!read.ok) throw new Error("the document is not canonical");
  return read.doc as unknown as JcsJsonValue;
};

/** Null when the change, recorded alone, replays to the document the editor held after it; what went wrong otherwise. */
async function fault({ name, before, after, change }: Change): Promise<string | null> {
  if (before.eq(after)) return null;
  const recorder = new EvidenceRecorder(undefined, version);
  recorder.record(change);
  recorder.close();
  const show = () => ` | ${name} | ${before} -> ${after}`;
  try {
    const built = await recorder.takeSegment({
      documentId: "rad", sessionId: "sesija", segmentId: "segment", evidenceProfileId: "profil", sequenceFrom: 1, predecessorSegmentHash: null,
    });
    if (built === null) return `nothing recorded${show()}`;
    const replay = await replayEvidenceSegmentsV2(canonical(before), [built.segment], createBrowserAcademicReplayer(version));
    if (!replay.ok) return `${JSON.stringify(replay)}${show()}`;
    expect(JSON.parse(replay.canonicalDocument)).toEqual(canonical(after));
    return null;
  } catch (error) {
    return `${(error as Error).message}${show()}`;
  }
}

/** What `change` is recorded as, alone. */
async function eventsOf({ change }: Change) {
  const recorder = new EvidenceRecorder(undefined, version);
  recorder.record(change);
  recorder.close();
  const built = await recorder.takeSegment({
    documentId: "rad", sessionId: "sesija", segmentId: "segment", evidenceProfileId: "profil", sequenceFrom: 1, predecessorSegmentHash: null,
  });
  return built!.segment.events;
}

/** The steps `change` is written as, without the ones that give new blocks their ids. */
const written = async (change: Change) =>
  (await eventsOf(change)).flatMap(({ steps }) => steps as { stepType: string }[]).map(({ stepType }) => stepType).filter((type) => type !== "attr");

/** The source of each event of `change` that puts text in, and that text. */
async function put(change: Change) {
  const texts = (value: unknown): string => {
    if (Array.isArray(value)) return value.map(texts).join("");
    if (value === null || typeof value !== "object") return "";
    const { type, text, content } = value as { type?: unknown; text?: unknown; content?: unknown };
    return type === "text" ? String(text) : texts(content);
  };
  return (await eventsOf(change)).map(({ source, steps }) => [source, (steps as { slice?: unknown }[]).map(({ slice }) => texts(slice)).join("")])
    .filter(([, text]) => text !== "");
}

async function expectReplay(changes: readonly Change[]) {
  for (const change of changes) expect(await fault(change)).toBeNull();
}

/** The position `offset` characters into the text block `index` (both cut to what there is). */
function place(index: number, offset: number): number {
  const starts: [number, number][] = [];
  editor.state.doc.descendants((node, pos) => {
    if (node.isTextblock) starts.push([pos + 1, node.content.size]);
    return !node.isTextblock;
  });
  const [start, size] = starts[index % starts.length]!;
  const at = start + Math.min(offset, size);
  // Never between the two halves of one character, where no caret stands.
  return /[\uD800-\uDBFF]$/u.test(editor.state.doc.textBetween(start, at)) ? at + 1 : at;
}

/** An atom block alone leaves no text to select. */
const hasText = () => editor.state.doc.content.content.some((block) => !block.isAtom);

function select(from: readonly [number, number], to = from) {
  if (!hasText()) return;
  const [a, b] = [place(...from), place(...to)].sort((x, y) => x - y);
  editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, a!, b!)));
}

const press = (key: string) => {
  const event = new KeyboardEvent("keydown", { key, keyCode: { Enter: 13, Backspace: 8, Delete: 46, Tab: 9 }[key]!, cancelable: true } as KeyboardEventInit);
  if (editor.view.someProp("handleKeyDown", (handle) => handle(editor.view, event)) || editor.state.selection.empty) return;
  if (key !== "Tab") editor.view.dispatch(editor.state.tr.deleteSelection());
};

const paste = (html: string) =>
  editor.view.pasteHTML(html, { type: "paste", isTrusted: true, clipboardData: { getData: () => html } } as unknown as ClipboardEvent);

/** The selection dragged to `to`, as prosemirror-view drops it. */
function drag(to: readonly [number, number]) {
  if (!hasText()) return;
  const { selection, tr } = editor.state;
  const at = place(...to);
  if (selection.empty || (at >= selection.from && at <= selection.to)) return;
  const slice = selection.content();
  tr.deleteSelection();
  tr.replaceRange(tr.mapping.map(at), tr.mapping.map(at), slice);
  tr.setMeta("uiEvent", "drop");
  editor.view.dispatch(tr);
}

const html = (blocks: readonly Block[]) => blocks.map(({ type, text, align, indent, level, variantGroup }) => {
  const data = Object.entries({ align, indent, level: type === "heading" ? undefined : level, "variant-group": variantGroup })
    .map(([key, value]) => (value === undefined ? "" : ` data-${key}="${value}"`)).join("");
  if (type === "heading") return `<h${level}>${text}</h${level}>`;
  if (type === "bulletItem") return `<ul><li${data}>${text}</li></ul>`;
  if (type === "orderedItem") return `<ol><li${data}>${text}</li></ol>`;
  if (type === "codeBlock") return `<pre><code>${text}</code></pre>`;
  return `<p${data}>${text}</p>`;
}).join("");

const words = fc.constantFrom("", "a", "Prvi", "Drugi tekst", "Š 😀");
const paragraph = fc.record({
  type: fc.constant("paragraph"), text: words, align: fc.constantFrom("center", "right", "justify"), indent: fc.integer({ min: 1, max: 5 }),
  variantGroup: fc.constant(GROUP),
}, { requiredKeys: ["type", "text"] });
const heading = fc.record({ type: fc.constant("heading"), text: words, level: fc.constantFrom(1, 2, 3) });
const item = fc.record({ type: fc.constantFrom("bulletItem", "orderedItem"), text: words, level: fc.integer({ min: 1, max: 3 }) }, { requiredKeys: ["type", "text"] });
const textBlock = fc.oneof({ weight: 5, arbitrary: paragraph }, { weight: 2, arbitrary: heading }, { weight: 2, arbitrary: item }) as fc.Arbitrary<Block>;
const anyBlock = fc.oneof(
  { weight: 9, arbitrary: textBlock },
  { weight: 1, arbitrary: fc.record({ type: fc.constantFrom("pageBreak", "codeBlock", "box", "quote"), text: words }) as fc.Arbitrary<Block> },
);
const spot = fc.tuple(fc.nat(5), fc.oneof(fc.constant(0), fc.constant(99), fc.nat(6)));
const step = fc.oneof(
  { weight: 4, arbitrary: fc.tuple(fc.constant("select" as const), spot, spot) },
  { weight: 2, arbitrary: fc.tuple(fc.constant("caret" as const), spot) },
  { weight: 4, arbitrary: fc.tuple(fc.constant("paste" as const), fc.array(textBlock, { minLength: 1, maxLength: 3 })) },
  { weight: 2, arbitrary: fc.tuple(fc.constant("drag" as const), spot) },
  { weight: 4, arbitrary: fc.tuple(fc.constantFrom("Enter", "Backspace", "Delete", "Tab")) },
  { weight: 1, arbitrary: fc.tuple(fc.constant("type" as const), fc.constantFrom("x", "nov ")) },
  { weight: 3, arbitrary: fc.tuple(fc.constantFrom("undo", "redo")) },
);

const JUSTIFIED = { align: "justify" };
const looks = () => editor.state.doc.content.content.map((block) => [block.type.name, block.textContent, block.attrs.align ?? block.attrs.level ?? block.attrs.indent ?? block.attrs.variantGroup ?? null]);

describe("blocks with their own attributes in a v5 work", () => {
  const over = [[0, 5], [1, 5]] as const;
  it.each<[string, Block[], Block[], readonly (readonly [number, number])[], unknown[]]>([
    ["plain paragraphs over justified ones", [p("Prvi stari", JUSTIFIED), p("Drugi stari", JUSTIFIED)], [p("Novi"), p("Zadnji")], over,
      [["paragraph", "Prvi Novi", "justify"], ["paragraph", "Zadnji stari", "justify"]]],
    ["justified paragraphs over plain ones", [p("Prvi stari"), p("Drugi stari")], [p("Novi", JUSTIFIED), p("Zadnji", JUSTIFIED)], over,
      [["paragraph", "Prvi Novi", null], ["paragraph", "Zadnji stari", null]]],
    ["a heading and a justified paragraph in front of a plain one", [p("Stari")], [h("Naslov"), p("Novi", JUSTIFIED)], [[0, 0]],
      [["heading", "Naslov", 2], ["paragraph", "NoviStari", null]]],
    ["a list and a paragraph from a heading into a justified paragraph", [h("Naslov"), p("Drugi stari", JUSTIFIED)], [li("Stavka"), p("Zadnji")], over,
      [["heading", "NasloStavka", 2], ["paragraph", "Zadnji stari", "justify"]]],
    ["items over items of another level", [li("Prva stara", 1), li("Druga stara", 2)], [li("Nova", 1), li("Zadnja")], over,
      [["bulletItem", "Prva Nova", 1], ["bulletItem", "Zadnja stara", null]]],
    ["plain paragraphs over indented ones", [p("Prvi stari", { indent: 1 }), p("Drugi stari", { indent: 2 })], [p("Novi"), p("Zadnji")], over,
      [["paragraph", "Prvi Novi", 1], ["paragraph", "Zadnji stari", null]]],
    ["indented paragraphs over plain ones", [p("Prvi stari"), p("Drugi stari")], [p("Novi", { indent: 1 }), p("Zadnji", { indent: 2 })], over,
      [["paragraph", "Prvi Novi", null], ["paragraph", "Zadnji stari", 2]]],
    ["a heading and a paragraph in front of an indented one", [p("Stari", { indent: 1 })], [h("Naslov"), p("Novi")], [[0, 0]],
      [["heading", "Naslov", 2], ["paragraph", "NoviStari", null]]],
    ["plain paragraphs over those of another version", [p("Prvi stari", { variantGroup: GROUP }), p("Drugi stari", { variantGroup: GROUP })], [p("Novi"), p("Zadnji")], over,
      [["paragraph", "Prvi Novi", GROUP], ["paragraph", "Zadnji stari", null]]],
  ])("%s: recorded, undone and redone", async (_name, work, pasted, [from, to], after) => {
    const { changes, as } = open(work);
    const before = looks();
    select(from!, to);
    as("paste", () => paste(html(pasted)));
    expect(looks()).toEqual(after);
    as("undo", () => editor.commands.undo());
    expect(looks()).toEqual(before);
    as("redo", () => editor.commands.redo());
    expect(looks()).toEqual(after);
    expect(changes).toHaveLength(3);
    await expectReplay(changes);
  });

  it("a paste into a later paragraph is written as the paste and the change of that paragraph's attributes", async () => {
    const { changes } = open([p("Prvi stari", { indent: 1 }), p("Drugi stari", { indent: 1 })]);
    select([0, 5], [1, 5]);
    paste(html([p("Novi"), p("Zadnji")]));
    expect(await written(changes[0]!)).toEqual(["replace", "replaceAround"]);
  });

  it("Backspace, Delete and Enter where two paragraphs of another alignment meet, and typing over both", async () => {
    const { changes, as } = open([p("Prvi", JUSTIFIED), p("Drugi"), p("Treći", { align: "center" }), h("Naslov"), li("Stavka", 2)]);
    as("Backspace", () => { select([1, 0]); press("Backspace"); });
    as("Enter", () => press("Enter"));
    as("type over", () => { select([1, 2], [2, 3]); editor.view.dispatch(editor.state.tr.insertText("x")); });
    as("Delete", () => { select([1, 0], [2, 3]); press("Delete"); });
    for (let i = 0; i < 4; i += 1) as("undo", () => editor.commands.undo());
    for (let i = 0; i < 4; i += 1) as("redo", () => editor.commands.redo());
    expect(changes.length).toBeGreaterThanOrEqual(10);
    await expectReplay(changes);
  });

  it("a selection dragged in front of the paragraph it began behind", async () => {
    const { changes, as } = open([li("Prva"), p("", JUSTIFIED), p("Treći")]);
    as("drag", () => { select([0, 2], [2, 2]); drag([0, 0]); });
    as("undo", () => editor.commands.undo());
    as("redo", () => editor.commands.redo());
    expect(changes).toHaveLength(3);
    await expectReplay(changes);
  });

  const BETWEEN = Array.from({ length: 40 }, (_, index) => p(`Odlomak ${index} koji ostaje na svom mjestu.`));
  it.each<[string, 4 | 5, Record<string, unknown>]>([["justified", 5, JUSTIFIED], ["indented", 5, { indent: 1 }], ["of another version", 4, { variantGroup: GROUP }]])(
    "text dragged past many paragraphs to one %s: only the dragged text is put in, dragged, undone and redone", async (_name, schemaVersion, attrs) => {
      const works: [Block[], readonly [number, number], readonly [number, number], readonly [number, number]][] = [
        [[h("Naslov"), p("Kratki"), ...BETWEEN, p("Zadnji", attrs)], [0, 0], [2, 0], [42, 0]],
        [[p("Prvi", attrs), ...BETWEEN, h("Naslov"), p("Kratki")], [41, 0], [42, 6], [0, 0]],
      ];
      for (const [work, from, to, at] of works) {
        const { changes, as } = open(work, schemaVersion);
        as("drag", () => { select(from, to); drag(at); });
        as("undo", () => editor.commands.undo());
        as("redo", () => editor.commands.redo());
        expect(changes).toHaveLength(3);
        await expectReplay(changes);
        expect(await Promise.all(changes.map(put))).toEqual([[["drop", "NaslovKratki"]], [["unattributed", "NaslovKratki"]], [["unattributed", "NaslovKratki"]]]);
        editor.destroy();
      }
    });

  type Spot = readonly [number, number];
  it.each<[string, Block[], Spot, Spot, Spot, string]>([
    ["the end of a paragraph and the start of a heading, to the front of the paragraph", [p("Prvi ostaje"), h("Naslov ostaje")], [0, 11], [1, 6], [0, 0], "Naslov"],
    ["the end of a heading and the start of a paragraph, to another heading", [h("Prvi ostaje"), p("Drugi ostaje"), h("Naslov")], [0, 4], [1, 5], [2, 0], " ostajeDrugi"],
    ["two ends that meet, to a paragraph in front", [p("Ovamo"), p("Prvi ostaje"), h("Naslov ostaje")], [1, 11], [2, 6], [0, 0], "Naslov"],
    ["a whole paragraph between two of another alignment", [p("Prvi ostaje", JUSTIFIED), p("Povučeni"), p("Drugi ostaje")], [0, 11], [2, 0], [0, 0], "Povučeni"],
    ["a paragraph longer than the one it passes", [p("a"), p("Povučeni odlomak je dulji"), h("Naslov")], [0, 1], [2, 3], [0, 0], "Povučeni odlomak je duljiNas"],
    ["no text at all, only the edge between two blocks", [h("Naslov"), p("Odlomak ostaje")], [0, 6], [1, 0], [0, 0], ""],
  ])("dragged %s: only the dragged text is put in, dragged, undone and redone", async (_name, work, from, to, at, text) => {
    const { changes, as } = open(work);
    as("drag", () => { select(from, to); drag(at); });
    as("undo", () => editor.commands.undo());
    as("redo", () => editor.commands.redo());
    expect(changes).toHaveLength(3);
    await expectReplay(changes);
    // The parts of one drag may be put in from the last to the first.
    const letters = (value: string) => [...value].sort().join("");
    for (const [index, change] of changes.entries()) {
      expect((await put(change)).map(([source, brought]) => [source, letters(brought!)]))
        .toEqual(text ? [[index === 0 ? "drop" : "unattributed", letters(text)]] : []);
    }
  });

  it("random drags in random works: no change puts in more than the dragged text", async () => {
    await fc.assert(fc.asyncProperty(fc.array(anyBlock, { minLength: 2, maxLength: 5 }), spot, spot, spot, async (blocks, from, to, at) => {
      if (blocks.every(({ type }) => type === "pageBreak")) return;
      const { changes, as } = open(blocks);
      try {
        select(from, to);
        const { doc, selection } = editor.state;
        const dragged = doc.textBetween(selection.from, selection.to).length;
        as("drag", () => drag(at));
        as("undo", () => editor.commands.undo());
        as("redo", () => editor.commands.redo());
        for (const change of changes) {
          if (change.before.eq(change.after)) continue;
          expect(await fault(change)).toBeNull();
          expect((await put(change)).map(([, text]) => text).join("").length).toBeLessThanOrEqual(dragged);
        }
      } finally {
        editor.destroy();
      }
    }), { numRuns: Number(process.env.RUNS ?? 300), seed: Number(process.env.SEED ?? 1) });
  }, 600_000);

  const SOURCE = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  const ATOMS = ["table", "pageBreak", "citation", "footnote", "inlineFormula"];
  /** What stands for each sign in the text of `openWith`; O is the character other programs write in place of an atom. */
  const SIGNS: Record<string, JSONContent> = {
    C: { type: "citation", attrs: { sourceId: SOURCE, locator: "7" } }, D: { type: "citation", attrs: { sourceId: SOURCE, locator: "8" } },
    F: { type: "footnote", attrs: { text: "Bilješka" } }, M: { type: "inlineFormula", attrs: { tex: "x^2" } }, O: { type: "text", text: "\ufffc" },
  };

  /** A work of blocks written as "kind:text", with an atom for each sign in braces; "table:1" is a table with 1 in a cell. */
  function openWith(kinds: readonly string[]) {
    const opened = open([p("x")]);
    const content = kinds.map((written, index): JSONContent => {
      const [type = "", text = ""] = written.split(":");
      const nodeId = id(index + 501);
      if (type === "table") return { type, attrs: { nodeId, rows: [["A", text], ["B", "2"]], header: true, stripes: false, landscape: false } };
      if (type === "pageBreak") return { type, attrs: { nodeId } };
      const inline = [...text.matchAll(/\{(\w)\}|[^{]+/gu)].map(([part, sign]) => (sign ? SIGNS[sign]! : { type: "text", text: part }));
      if (type === "box") return { type, attrs: { nodeId, kind: "remark" }, content: [{ type: "paragraph", attrs: { nodeId: id(index + 601) }, content: inline }] };
      return { type, attrs: { nodeId, ...(type === "heading" ? { level: 2 } : {}) }, content: inline };
    });
    const sources = [{ id: SOURCE, type: "book", title: "Ogledna knjiga", authors: [], year: "2020" }];
    const work = editor.schema.nodeFromJSON({ type: "doc", attrs: { sources }, content });
    work.check();
    editor.view.dispatch(editor.state.tr.replaceWith(0, editor.state.doc.content.size, work.content).setMeta("addToHistory", false));
    opened.changes.length = 0;
    return opened;
  }

  /** The kinds of the atoms in `value`, a slice or a list of steps. */
  function atomsIn(value: unknown): string[] {
    if (Array.isArray(value)) return value.flatMap(atomsIn);
    if (value === null || typeof value !== "object") return [];
    const { type, slice, content } = value as { type?: unknown; slice?: unknown; content?: unknown };
    return ATOMS.includes(type as string) ? [type as string] : [...atomsIn(slice), ...atomsIn(content)];
  }
  const atomsPut = async (change: Change) => (await eventsOf(change)).flatMap(({ steps }) => atomsIn(steps));

  it.each<[string, string[], Spot, Spot, Spot, string, string[]]>([
    ["past a table, to a box in front of it", ["box:Prvi okvir", "table:1", "heading", "paragraph:Odlomak", "bulletItem:Stavka", "box:Zadnji okvir"],
      [1, 0], [4, 1], [0, 99], "OdlomakStavkaZ", []],
    ["with a table, behind a footnote", ["table:1", "box:x{O}y{C}", "table:1", "paragraph:b{F}c", "pageBreak", "table:1"], [0, 99], [1, 2], [1, 99], "b", ["footnote", "table"]],
    ["with the sign of an atom in its text, past a table", ["box:Prvi okvir", "table:1", "heading", "paragraph:x{O}y", "box:Zadnji okvir"],
      [1, 0], [3, 1], [0, 99], "x\ufffcyZ", []],
    ["with a citation and a formula, past a table", ["box:Prvi okvir", "table:1", "heading", "paragraph:a{C}b{M}", "box:Zadnji okvir"],
      [1, 0], [3, 1], [0, 99], "abZ", ["citation", "inlineFormula"]],
  ])("text dragged %s: only what was dragged is put in", async (_name, work, from, to, at, text, atoms) => {
    const { changes, as } = openWith(work);
    as("drag", () => { select(from, to); drag(at); });
    expect(changes).toHaveLength(1);
    await expectReplay(changes);
    expect((await put(changes[0]!)).map(([, brought]) => [...brought!].sort().join(""))).toEqual([[...text].sort().join("")]);
    expect((await atomsPut(changes[0]!)).sort()).toEqual(atoms);
  });

  it("random drags in works with tables and atoms: no drag puts in more than the dragged text and atoms", async () => {
    const text = fc.constantFrom("", "a", "Prvi", "Drugi {C}tekst", "{C}{D}", "b{F}c", "{M}", "{O}", "x{O}y{C}", "{D}kraj");
    const block = fc.oneof(
      { weight: 6, arbitrary: fc.tuple(fc.constantFrom("paragraph", "paragraph", "bulletItem", "box"), text).map((parts) => parts.join(":")) },
      { weight: 2, arbitrary: fc.constantFrom("heading", "heading:Naslov", "heading:Na{O}") },
      { weight: 3, arbitrary: fc.constantFrom("table:1", "table:1", "table:2", "pageBreak") },
    );
    await fc.assert(fc.asyncProperty(fc.array(block, { minLength: 2, maxLength: 7 }), spot, spot, spot, async (blocks, from, to, at) => {
      if (blocks.every((kind) => /^(?:table|pageBreak)/u.test(kind))) return;
      const { changes, as } = openWith(blocks);
      try {
        select(from, to);
        const { doc, selection } = editor.state;
        const length = doc.textBetween(selection.from, selection.to).length;
        const dragged = atomsIn(selection.content().content.toJSON());
        try {
          as("drag", () => drag(at));
        } catch (error) {
          // A heading takes no footnote: ProseMirror refuses the drop, and there is nothing to record.
          if (!/^Invalid content for node/u.test((error as Error).message)) throw error;
          return;
        }
        as("undo", () => editor.commands.undo());
        as("redo", () => editor.commands.redo());
        for (const change of changes) {
          if (change.before.eq(change.after)) continue;
          expect(await fault(change)).toBeNull();
          expect((await put(change)).map(([, brought]) => brought).join("").length).toBeLessThanOrEqual(length);
          // Undo may itself put back whole blocks the drag only passed, with their atoms.
          if (change.name === "undo") continue;
          const left = [...dragged];
          for (const atom of await atomsPut(change)) {
            expect(left).toContain(atom);
            left.splice(left.indexOf(atom), 1);
          }
        }
      } finally {
        editor.destroy();
      }
    }), { numRuns: Number(process.env.RUNS ?? 400), seed: Number(process.env.SEED ?? 1) });
  }, 600_000);

  it("a paragraph of another version in a v4 work", async () => {
    const { changes, as } = open([p("Prvi stari"), p("Drugi stari", { variantGroup: GROUP })], 4);
    select([0, 5], [1, 5]);
    as("paste", () => paste(html([p("Novi"), p("Zadnji")])));
    as("undo", () => editor.commands.undo());
    expect(changes).toHaveLength(2);
    await expectReplay(changes);
  });

  it("random edits of random works: every recorded change replays", async () => {
    await fc.assert(fc.asyncProperty(fc.array(anyBlock, { minLength: 1, maxLength: 5 }), fc.array(step, { minLength: 1, maxLength: 8 }), async (blocks, steps) => {
      if (blocks.every(({ type }) => type === "pageBreak")) return;
      const { changes, as } = open(blocks);
      try {
        for (const [kind, a, b] of steps) {
          const act = () => {
            if (kind === "select") select(a, b);
            else if (kind === "caret") select(a);
            else if (kind === "paste") paste(html(a));
            else if (kind === "drag") drag(a);
            else if (kind === "type") editor.view.dispatch(editor.state.tr.insertText(a));
            else if (kind === "undo") editor.commands.undo();
            else if (kind === "redo") editor.commands.redo();
            else press(kind);
          };
          try {
            as(`${kind} ${JSON.stringify([a, b])}`, act);
          } catch (error) {
            // Enter over a code block and a box: Tiptap refuses its own division, and the document stays. Nothing to record.
            if (kind !== "Enter" || !/^Invalid content for node type/u.test((error as Error).message)) throw error;
          }
        }
        for (const change of changes) {
          const found = await fault(change);
          if (found !== null) throw new Error(found);
        }
      } finally {
        editor.destroy();
      }
    }), { numRuns: Number(process.env.RUNS ?? 300), seed: Number(process.env.SEED ?? 1) });
  }, 600_000);
});
