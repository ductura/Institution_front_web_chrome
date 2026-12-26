// @vitest-environment node
// IP-1 (ductura/.github, docs/plan/reprodukcija-i-editor/ISTODOBNO-PISANJE.md): a trial, not a feature.
// Several headless editors write in one work with `prosemirror-collab`; an in-memory server takes
// only a segment that continues its last state, as the real one does. Invented text and ids only.
import { Editor } from "@tiptap/core";
import { redo, undo } from "@tiptap/pm/history";
import type { Node as PmNode } from "@tiptap/pm/model";
import { Selection, type Transaction } from "@tiptap/pm/state";
import { ReplaceStep, type Step } from "@tiptap/pm/transform";
import { sendableSteps } from "prosemirror-collab";
import { describe, expect, it } from "vitest";

import { BOX_KINDS } from "../document/document/schema";
import { REVISION_ZERO_V4_SHA256, REVISION_ZERO_V5_SHA256, revisionZeroDocumentV4, revisionZeroDocumentV5 } from "../document/document/revision-zero";
import { digestCanonicalDocumentV2, replayEvidenceSegmentsV2 } from "../document/forensics/evidence-replay-v2";
import type { EvidenceEventV4, EvidenceSegment, EvidenceSource } from "../document/forensics/evidence-segment-v2";
import type { JcsJsonValue } from "../document/forensics/jcs";
import { createBrowserAcademicReplayer, unmarkInlineAtoms } from "../document/forensics/replay/edit-steps-versioned-browser-replayer";

import { V4_CORE_EXTENSIONS } from "./extensions-v4";
import { isForeign, simultaneousPlugins } from "./foreign-steps";
import { canonicalToTiptapV4, canonicalToTiptapV5, tiptapToCanonicalV4, tiptapToCanonicalV5 } from "./interop-v4";
import { createEditorExtensionsV4, createEditorExtensionsV5 } from "./schema";
import { UnsentChanges, type ReturnedText, type Shipment } from "./unsent-changes";

type TrialVersion = 4 | 5;
const IMPORT = { importId: "11111111-0000-4000-8000-111111111111", importManifestSha256: "1".repeat(64) };
const zeroOf = (version: TrialVersion) => (version === 5 ? revisionZeroDocumentV5() : revisionZeroDocumentV4()) as unknown as JcsJsonValue;

/** What the trial counts; none of these is an error by itself. */
type TrialCounts = {
  stale: number;
  segments: number;
  bytes: number;
  /** Characters a writer typed that never reached the work and were handed back: what they stood in was deleted. */
  returnedChars: number;
  /** Characters another writer had already saved that a moved deletion took with it. */
  sweptChars: number;
};
const noCounts = (): TrialCounts => ({ stale: 0, segments: 0, bytes: 0, returnedChars: 0, sweptChars: 0 });

/** The server's rule of today: a segment is taken only on the exact last state, else `stale_base`. */
class TrialServer {
  readonly segments: { revision: number; segment: Uint8Array; sha256: string; author: string; read: EvidenceSegment }[] = [];
  private readonly keys = new Map<string, number>();
  private documentHash: string;
  private document: JcsJsonValue;
  constructor(private readonly version: TrialVersion) {
    this.document = zeroOf(version);
    this.documentHash = version === 5 ? REVISION_ZERO_V5_SHA256 : REVISION_ZERO_V4_SHA256;
  }
  get revision() {
    return this.segments.length;
  }
  async commit(author: string, shipment: Shipment): Promise<{ status: "accepted"; revision: number } | { status: "stale_base" }> {
    const known = this.keys.get(shipment.clientTransactionId);
    if (known !== undefined) return { status: "accepted", revision: known };
    if (shipment.baseRevision !== this.revision) return { status: "stale_base" };
    const read = JSON.parse(new TextDecoder().decode(shipment.segment)) as EvidenceSegment;
    const last = this.segments.at(-1);
    if (read.predecessorSegmentHash !== (last?.sha256 ?? null) || read.sequenceFrom !== (last?.read.sequenceTo ?? 0) + 1 || read.initialDocumentHash !== this.documentHash) {
      throw new Error("the segment does not continue the chain");
    }
    // As the server does before it stores a segment: one it refuses would stop this writer's sending for good.
    const replayed = await replayEvidenceSegmentsV2(this.document, [read], createBrowserAcademicReplayer(this.version));
    if (!replayed.ok || replayed.documentSha256 !== read.finalDocumentHash) throw new Error(`the server refuses the segment: ${JSON.stringify(replayed)} ${JSON.stringify(read.events.map(({ steps }) => steps)).slice(0, 400)}`);
    this.document = JSON.parse(replayed.canonicalDocument) as JcsJsonValue;
    const revision = this.revision + 1;
    this.segments.push({ revision, segment: shipment.segment, sha256: shipment.segmentHash, author, read });
    this.keys.set(shipment.clientTransactionId, revision);
    this.documentHash = read.finalDocumentHash;
    return { status: "accepted", revision };
  }
}

/** One member's editor, with their changes the server has not confirmed yet. */
class TrialWriter {
  editor!: Editor;
  unsent!: UnsentChanges;
  readonly returned: ReturnedText[] = [];
  /** Letters that stood on this sheet twice: a paragraph moved while another writer deleted it stands in both places (IP-9). */
  readonly twice = new Set<string>();
  private sent = 0;

  constructor(readonly name: string, private readonly version: TrialVersion, private readonly server: TrialServer, private readonly counts: TrialCounts, private readonly now: () => number) {
    this.open((version === 5 ? canonicalToTiptapV5(revisionZeroDocumentV5()) : canonicalToTiptapV4(revisionZeroDocumentV4())) as object, 0, { predecessorSegmentHash: null, sequenceFrom: 1 });
  }
  private open(content: object, revision: number, head: UnsentChanges["base"]["head"]) {
    const { name, version } = this;
    const v5 = version === 5;
    this.editor = new Editor({
      element: null,
      extensions: v5 ? createEditorExtensionsV5() : createEditorExtensionsV4(),
      enableCoreExtensions: V4_CORE_EXTENSIONS,
      content,
    });
    const plugins = simultaneousPlugins(this.editor.extensionManager.plugins, name);
    this.editor.view.updateState(this.editor.state.reconfigure({ plugins }));
    this.unsent = new UnsentChanges(this.editor, version, revision, head,
      { documentId: "rad-izmisljeni", sessionId: `sesija-${name}`, evidenceProfileId: "profil-izmisljeni" }, () => `${name}-${this.sent += 1}`);
    this.editor.on("transaction", ({ transaction, appendedTransactions }) => {
      if (!isForeign(transaction)) this.unsent.note([transaction, ...appendedTransactions], { source: this.source, at: this.now(), alone: this.imported, ...(this.imported && { studioImport: IMPORT }) });
    });
  }

  /** The tab closes, and another one opens on what it kept: only values that a journal can hold come along. */
  reopen() {
    const { revision, head, document } = this.unsent.base;
    const kept = structuredClone(this.unsent.kept());
    const text = wordsOf(this.state.doc);
    this.editor.destroy();
    const saved = (this.version === 5 ? tiptapToCanonicalV5 : tiptapToCanonicalV4)(document.toJSON());
    if (!saved.ok) throw new Error("the base is no valid document");
    this.open((this.version === 5 ? canonicalToTiptapV5 : canonicalToTiptapV4)(JSON.parse(JSON.stringify(saved.doc)) as never) as object, revision, head);
    this.unsent.restore(kept);
    if (wordsOf(this.state.doc) !== text) throw new Error("the reopened sheet is another one");
  }

  private source: EvidenceSource = "editor";
  private imported = false;
  get state() {
    return this.editor.state;
  }
  dispatch(tr: Transaction, source: EvidenceSource = "editor", imported = false) {
    this.source = source;
    this.imported = imported;
    this.editor.view.dispatch(tr);
  }
  get waiting() {
    return this.unsent.waiting;
  }

  /** Puts others' segments into the sheet and moves our own changes over them. */
  async pull(): Promise<void> {
    const before = this.removed();
    if ((await this.unsent.receive(this.server.segments)) === "refused") throw new Error("the sheet did not take the segments");
    this.counts.sweptChars += Math.max(0, this.removed() - before);
    const seen = new Set<string>();
    for (const letter of wordsOf(this.state.doc).match(LETTER) ?? []) (seen.has(letter) ? this.twice : seen).add(letter);
    this.keep();
  }
  private keep() {
    const back = this.unsent.takeReturned();
    this.returned.push(...back);
    this.counts.returnedChars += back.reduce((sum, { text }) => sum + text.length, 0);
  }
  /** The characters our waiting changes take away: the library keeps the inverse of each beside it, and that one brings them back. */
  private removed(): number {
    const kept = this.state.plugins.map((plugin) => plugin.getState(this.state) as { unconfirmed?: { inverted: Step }[] } | undefined).find((value) => value?.unconfirmed);
    return (kept?.unconfirmed ?? []).reduce((sum, { inverted }) => sum + (inverted instanceof ReplaceStep ? inverted.slice.content.textBetween(0, inverted.slice.content.size).length : 0), 0);
  }

  /** Offers the next shipment; `lost`: the server got it and its answer never came. */
  async push(lost = false): Promise<void> {
    const shipment = await this.unsent.next();
    this.keep();
    if (shipment === null) return;
    const answer = await this.server.commit(this.name, shipment);
    if (lost) return this.unsent.answered(shipment.clientTransactionId, { status: "transport_error" });
    this.unsent.answered(shipment.clientTransactionId, answer);
    if (answer.status === "stale_base") this.counts.stale += 1;
    else {
      this.counts.segments += 1;
      this.counts.bytes += shipment.segment.byteLength;
    }
  }

  /** The exact document this editor holds, in the form the record hashes. */
  async digest(): Promise<string> {
    const candidate = (this.version === 5 ? tiptapToCanonicalV5 : tiptapToCanonicalV4)(unmarkInlineAtoms(this.state.doc).toJSON());
    if (!candidate.ok) throw new Error("the sheet holds no valid document");
    return (await digestCanonicalDocumentV2(candidate.doc as unknown as JcsJsonValue)).sha256;
  }
}

/** Every writer sends and reads until nothing waits anywhere. */
async function settle(writers: readonly TrialWriter[], server: TrialServer): Promise<void> {
  for (let round = 0; round < 200; round++) {
    for (const writer of writers) {
      await writer.push();
      await writer.pull();
    }
    for (const writer of writers) await writer.pull();
    if (writers.every((writer) => !writer.waiting)) return;
  }
  throw new Error(`still waiting after 200 rounds at revision ${server.revision}`);
}

/** All editors hold one document, and the chain replays from the empty work to exactly that. */
async function agreement(writers: readonly TrialWriter[], server: TrialServer, version: TrialVersion): Promise<"same" | "editors_differ" | "replay_differs"> {
  const held = await Promise.all(writers.map((writer) => writer.digest()));
  if (new Set(held).size !== 1) return "editors_differ";
  const replayed = await replayEvidenceSegmentsV2(zeroOf(version), server.segments.map(({ read }) => read), createBrowserAcademicReplayer(version));
  return replayed.ok && replayed.documentSha256 === held[0] ? "same" : "replay_differs";
}

// IP-1: the trial of writing together, on the schemas works use today. `COLLAB_TRIAL=10000` runs the full count
// (`COLLAB_SEED` starts it elsewhere); every run prints what happened to the moved changes.
const COLLISIONS = Number(process.env.COLLAB_TRIAL ?? 60);
const SEED = Number(process.env.COLLAB_SEED ?? 1);

function random(seed: number) {
  let a = seed * 2654435761;
  return (below: number) => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) % below;
  };
}

function start(version: TrialVersion, people: number, now: () => number = () => 1_000) {
  const server = new TrialServer(version);
  const counts = noCounts();
  const writers = Array.from({ length: people }, (_, i) => new TrialWriter(`clan${i + 1}`, version, server, counts, now));
  return { server, counts, writers };
}

/** Three paragraphs every writer has confirmed. */
async function opening(version: TrialVersion, people: number, now?: () => number) {
  const trial = start(version, people, now);
  const first = trial.writers[0]!;
  for (const [i, text] of ["Prvi probni odlomak.", "Drugi odlomak o vrtu.", "Treći odlomak za kraj."].entries()) {
    if (i > 0) first.dispatch(first.state.tr.split(first.state.doc.content.size - 1));
    first.dispatch(first.state.tr.insertText(text, first.state.doc.content.size - 1));
  }
  await settle(trial.writers, trial.server);
  return trial;
}

type Edit = (writer: TrialWriter, pick: (below: number) => number) => void;
const place = (writer: TrialWriter, pick: (below: number) => number) => {
  const $at = writer.state.doc.resolve(pick(writer.state.doc.content.size + 1));
  // Always in text, never a selected table.
  return (Selection.findFrom($at, 1, true) ?? Selection.findFrom($at, -1, true))!.from;
};
const range = (writer: TrialWriter, pick: (below: number) => number) => {
  const a = place(writer, pick);
  const b = place(writer, pick);
  return [Math.min(a, b), Math.max(a, b)] as const;
};
const EDITS: Edit[] = [
  (writer, pick) => writer.dispatch(writer.state.tr.insertText("abcdefghij".slice(0, 1 + pick(9)), place(writer, pick))),
  (writer, pick) => writer.dispatch(writer.state.tr.insertText(` ${writer.name} `, place(writer, pick))),
  (writer, pick) => writer.dispatch(writer.state.tr.split(place(writer, pick))),
  (writer, pick) => {
    const [from, to] = range(writer, pick);
    if (from < to) writer.dispatch(writer.state.tr.delete(from, Math.min(to, from + 1 + pick(40))));
  },
  (writer, pick) => {
    const [from, to] = range(writer, pick);
    if (from < to) writer.dispatch(writer.state.tr.addMark(from, to, writer.state.schema.marks.bold!.create()));
  },
  (writer, pick) => {
    const at = place(writer, pick);
    const { heading, bulletItem, paragraph } = writer.state.schema.nodes;
    const [type, attrs] = ([[heading!, { level: 1 }], [bulletItem!, {}], [paragraph!, {}]] as const)[pick(3)]!;
    writer.dispatch(writer.state.tr.setBlockType(at, at, type, attrs));
  },
];

const TABLE = { rows: [["a", "b"], ["c", "d"]], header: true, stripes: false, landscape: false, title: null, source: null, headerFill: null, cellFills: null, merges: null, nodeId: null };

/** Every word on the sheet, those in tables too. */
const wordsOf = (doc: PmNode) => JSON.stringify(doc.toJSON());
const LETTER = /[\uac00-\ud7a3]/gu;
type Mixed = (writer: TrialWriter, pick: (below: number) => number, words: () => string) => void;
/** The edits of a real sheet, mixed: whole blocks come in, move and go, tables change, and any of it is undone and redone. */
const MIXED: Mixed[] = [
  (writer, pick, words) => writer.dispatch(writer.state.tr.insertText(words(), place(writer, pick))),
  (writer, pick, words) => writer.dispatch(writer.state.tr.insertText(words(), place(writer, pick)), "paste"),
  // An import, as the product puts it in: whole blocks between two others, or into a paragraph it splits.
  (writer, pick, words) => {
    const { paragraph, table } = writer.state.schema.nodes;
    const block = () => paragraph!.create(null, writer.state.schema.text(words()));
    const blocks = [block(), ...(pick(2) === 0 ? [table!.create({ ...TABLE, rows: [[words(), "b"]] }), block()] : [])];
    const $at = writer.state.doc.resolve(place(writer, pick));
    const { tr } = writer.state;
    if (pick(2) === 0 && $at.depth === 1) tr.split($at.pos).insert($at.pos + 1, blocks);
    else tr.insert($at.before(1), blocks);
    writer.dispatch(tr, "paste", true);
  },
  (writer, pick) => {
    const { doc, tr } = writer.state;
    const $at = doc.resolve(place(writer, pick));
    const [from, node] = [$at.before(1), $at.node(1)];
    tr.delete(from, from + node.nodeSize);
    const to = pick(tr.doc.childCount + 1);
    writer.dispatch(tr.insert(tr.doc.children.slice(0, to).reduce((pos, child) => pos + child.nodeSize, 0), node));
  },
  (writer, pick) => {
    const $at = writer.state.doc.resolve(place(writer, pick));
    if (writer.state.doc.childCount > 1) writer.dispatch(writer.state.tr.delete($at.before(1), $at.after(1)));
  },
  (writer, pick, words) => {
    const $at = writer.state.doc.resolve(place(writer, pick));
    writer.dispatch(writer.state.tr.insert($at.before(1), writer.state.schema.nodes.table!.create({ ...TABLE, rows: [[words(), words()]] })));
  },
  (writer, pick, words) => {
    const tables: number[] = [];
    writer.state.doc.descendants((node, pos) => { if (node.type.name === "table") tables.push(pos); });
    if (tables.length === 0) return;
    const pos = tables[pick(tables.length)]!;
    const node = writer.state.doc.nodeAt(pos)!;
    const { tr } = writer.state;
    if (pick(3) === 0) writer.dispatch(tr.setNodeAttribute(pos, "title", words()));
    else {
      const rows = (node.attrs.rows as string[][]).map((row, i) => (i === 0 ? [words(), ...row.slice(1)] : row));
      writer.dispatch(pick(2) === 0 ? tr.setNodeAttribute(pos, "rows", rows) : tr.setNodeMarkup(pos, undefined, { ...node.attrs, rows }));
    }
  },
  // A box round one paragraph, and out of it again.
  function boxed(writer, pick) {
    const $at = writer.state.doc.resolve(place(writer, pick));
    const inside = $at.blockRange()!;
    const { box, paragraph } = writer.state.schema.nodes;
    if ($at.depth === 2) writer.dispatch(writer.state.tr.lift(inside, 0));
    else if ($at.parent.type === paragraph) writer.dispatch(writer.state.tr.wrap(inside, [{ type: box!, attrs: { kind: BOX_KINDS[0] } }]));
  },
  (writer) => { undo(writer.state, (tr) => { writer.dispatch(tr); }); },
  (writer) => { redo(writer.state, (tr) => { writer.dispatch(tr); }); },
  ...EDITS.slice(2),
];

/** Flows that once went wrong: a refused step after an undone heading, and a selected table with no block at its mapped place. */
const KNOWN = [
  { seed: 977_064, edits: MIXED.filter(({ name }) => name !== "boxed") },
  { seed: 977_024, edits: MIXED },
];

/** Which characters a writer typed, each used once in a whole trial, and where each came from. */
type Typed = Map<string, { writer: TrialWriter; source: EvidenceSource; at: number }>;
/** One edit that also writes down every new character, and those the writer took away again themselves. */
function tracked(writer: TrialWriter, pick: (below: number) => number, typed: Typed, taken: Set<string>, at: number): void {
  const held = new Set(writer.state.doc.textContent);
  if (pick(2) === 0) {
    const source: EvidenceSource = pick(3) === 0 ? "paste" : "editor";
    const letters = Array.from({ length: 1 + pick(5) }, (_, i) => String.fromCodePoint(0xac00 + typed.size + i));
    for (const letter of letters) typed.set(letter, { writer, source, at });
    const [from, to] = pick(4) === 0 ? range(writer, pick) : [place(writer, pick)];
    writer.dispatch(writer.state.tr.insertText(letters.join(""), from, Math.min(to ?? from, from + 5)), source);
  } else EDITS[2 + pick(4)]!(writer, pick);
  const left = new Set(writer.state.doc.textContent);
  for (const letter of held) if (!left.has(letter)) taken.add(letter);
}

const source = (id: string, title: string) => ({
  id, type: "book", title, year: 2021, authors: [{ kind: "person", family: "Sintetična", given: "Ana" }], place: "Zagreb", publisher: "Sintetična naklada",
});

describe("writing together (IP-1 trial)", () => {
  it("two writers in the same paragraph, one pressing Enter: both texts stay", async () => {
    const trial = await opening(5, 2);
    const [ana, ivo] = trial.writers as [TrialWriter, TrialWriter];
    ana.dispatch(ana.state.tr.split(6));
    ivo.dispatch(ivo.state.tr.insertText("vrlo ", 6));
    await settle(trial.writers, trial.server);
    expect(ana.state.doc.textContent).toContain("vrlo ");
    expect(ana.state.doc.childCount).toBe(4);
    expect(await agreement(trial.writers, trial.server, 5)).toBe("same");
    expect(trial.counts).toMatchObject({ returnedChars: 0, sweptChars: 0 });
  });

  // What the plan names as open (§3, items 6 and 7; §4). The editors agree and the replay is exact, but not all of it stays:
  // each of these is turned round by its own task, IP-8 and IP-9.
  it("known limit, IP-8: text typed into a paragraph another writer deleted is handed back, but no page shows it yet", async () => {
    const trial = await opening(5, 2);
    const [ana, ivo] = trial.writers as [TrialWriter, TrialWriter];
    const second = ana.state.doc.child(0).nodeSize;
    ivo.dispatch(ivo.state.tr.insertText("važno", second + 5));
    ana.dispatch(ana.state.tr.delete(second, second + ana.state.doc.child(1).nodeSize));
    await ana.push();
    await settle(trial.writers, trial.server);
    expect(ivo.state.doc.textContent).not.toContain("važno");
    expect(ivo.returned.map(({ text }) => text)).toEqual(["važno"]);
    expect(await agreement(trial.writers, trial.server, 5)).toBe("same");
  });

  it("known limit, IP-9: of two sources added at once only one stays", async () => {
    const trial = await opening(5, 2);
    const [ana, ivo] = trial.writers as [TrialWriter, TrialWriter];
    ana.dispatch(ana.state.tr.setDocAttribute("sources", [source("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", "Prva probna")]));
    ivo.dispatch(ivo.state.tr.setDocAttribute("sources", [source("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", "Druga probna")]));
    await settle(trial.writers, trial.server);
    expect((ana.state.doc.attrs.sources as { title: string }[]).map(({ title }) => title)).toEqual(["Druga probna"]);
    expect(await agreement(trial.writers, trial.server, 5)).toBe("same");
  });

  it("known limit, IP-9: of two cells of one table changed at once only the first saved stays", async () => {
    const trial = await opening(5, 2);
    const [ana, ivo] = trial.writers as [TrialWriter, TrialWriter];
    const at = ana.state.doc.child(0).nodeSize;
    ana.dispatch(ana.state.tr.insert(at, ana.state.schema.nodes.table!.create(TABLE)));
    await settle(trial.writers, trial.server);
    ana.dispatch(ana.state.tr.setNodeAttribute(at, "rows", [["a", "b"], ["ana", "d"]]));
    ivo.dispatch(ivo.state.tr.setNodeAttribute(at, "rows", [["a", "b"], ["c", "ivo"]]));
    await settle(trial.writers, trial.server);
    expect(ana.state.doc.child(1).attrs.rows).toEqual([["a", "b"], ["ana", "d"]]);
    expect(await agreement(trial.writers, trial.server, 5)).toBe("same");
  });

  it("Enter at the start of a paragraph whose kind another writer changes keeps the empty line, with its own id", async () => {
    const trial = await opening(5, 2);
    const [ana, ivo] = trial.writers as [TrialWriter, TrialWriter];
    ivo.dispatch(ivo.state.tr.split(1));
    ana.dispatch(ana.state.tr.setBlockType(1, 1, ana.state.schema.nodes.heading!, { level: 1 }));
    await ana.push();
    await settle(trial.writers, trial.server);
    expect(trial.counts.returnedChars).toBe(0);
    expect(ivo.state.doc.childCount).toBe(4);
    expect(new Set(ivo.state.doc.children.map((block) => block.attrs.nodeId as string)).size).toBe(4);
    expect(await agreement(trial.writers, trial.server, 5)).toBe("same");
  });

  // `COLLAB_PAGES=120 COLLAB_ROUNDS=60` measures a long work: every writer types without a pause and sends every 2 s.
  it("a long work written by 2, 4 and 6 people: the time of one round and the size of the record", async () => {
    const pages = Number(process.env.COLLAB_PAGES ?? 2);
    const rounds = Number(process.env.COLLAB_ROUNDS ?? 3);
    for (const people of [2, 4, 6]) {
      let clock = 1_000;
      const { server, counts, writers } = start(5, people, () => clock);
      const first = writers[0]!;
      const { paragraph } = first.state.schema.nodes;
      // About 300 words on a page, in three paragraphs.
      const text = "Probna rečenica o vrtu i vodi za ovaj pokus. ".repeat(13).trim();
      first.dispatch(first.state.tr.insert(first.state.doc.content.size, Array.from({ length: pages * 3 }, () => paragraph!.create(null, first.state.schema.text(text)))));
      await settle(writers, server);
      const opened = server.revision;
      const bytes = counts.bytes;
      const push: number[] = [];
      const pull: number[] = [];
      for (let round = 0; round < rounds; round++) {
        clock += 2_000;
        for (const [i, writer] of writers.entries()) {
          // Six characters a second, each writer in a paragraph of their own.
          const at = writer.state.doc.resolve(1 + Math.floor((writer.state.doc.content.size * (i + 0.5)) / people)).end();
          for (const letter of "vrt i voda  ") writer.dispatch(writer.state.tr.insertText(letter, at));
        }
        while (writers.some((writer) => writer.waiting)) {
          for (const writer of writers) {
            const a = performance.now();
            await writer.push();
            const b = performance.now();
            await writer.pull();
            push.push(b - a);
            pull.push(performance.now() - b);
          }
        }
      }
      for (const writer of writers) await writer.pull();
      expect(await agreement(writers, server, 5)).toBe("same");
      const at = (values: number[], share: number) => Math.round([...values].sort((a, b) => a - b)[Math.floor(values.length * share)]! * 10) / 10;
      const segments = server.revision - opened;
      console.info(`${pages} pages, ${people} writers: ${JSON.stringify({
        segments, segmentsPerHour: Math.round((segments / (rounds * 2)) * 3600), bytesPerSegment: Math.round((counts.bytes - bytes) / segments), stale: counts.stale,
        sendMs: { p50: at(push, 0.5), p95: at(push, 0.95) }, takeMs: { p50: at(pull, 0.5), p95: at(pull, 0.95) },
      })}`);
      for (const writer of writers) writer.editor.destroy();
    }
  }, 3_600_000);

  for (const version of [4, 5] as const) {
    it(`random collisions of 2, 4 and 6 writers on schema v${version}: one text, exact replay`, async () => {
      const total = noCounts();
      const wrong: string[] = [];
      for (let i = 0; i < COLLISIONS; i++) {
        const pick = random(SEED + i);
        const { server, counts, writers } = await opening(version, [2, 4, 6][pick(3)]!);
        try {
          for (let turn = 0; turn < 2; turn++) {
            for (const writer of writers) for (let n = 1 + pick(3); n > 0; n--) EDITS[pick(EDITS.length)]!(writer, pick);
            await settle(turn === 0 ? writers : [...writers].reverse(), server);
          }
          const result = await agreement(writers, server, version);
          if (result !== "same") wrong.push(`${SEED + i}: ${result}`);
        } catch (error) {
          wrong.push(`${SEED + i}: ${(error as Error).message}`);
        }
        for (const key of Object.keys(total) as (keyof typeof total)[]) total[key] += counts[key];
        for (const writer of writers) writer.editor.destroy();
      }
      console.info(`v${version}: ${COLLISIONS} collisions, ${wrong.length} wrong`, JSON.stringify(total));
      expect(wrong).toEqual([]);
    }, 3_600_000);

    // The queue must always empty, whatever the sheet is changed with: one change that cannot go never holds the rest back.
    it(`random mixed edits on schema v${version}: imports, moved and deleted blocks, tables, undo and redo, tabs closed and opened; the queue empties, nothing is lost or handed back twice`, async () => {
      const wrong: string[] = [];
      const sums = { typed: 0, returned: 0, imports: 0 };
      const flows = [...Array.from({ length: COLLISIONS }, (_, i) => ({ seed: SEED + 900_000 + i, edits: MIXED })), ...KNOWN];
      for (const { seed, edits } of flows) {
        const pick = random(seed);
        const { server, writers } = await opening(version, 2 + pick(2));
        const held = new Map<string, TrialWriter>();
        const taken = new Set<string>();
        try {
          for (let turn = 0; turn < 3; turn++) {
            for (const writer of writers) for (let n = 1 + pick(4); n > 0; n--) {
              const before = new Set(wordsOf(writer.state.doc).match(LETTER));
              const fresh: string[] = [];
              const words = () => {
                const letters = Array.from({ length: 1 + pick(3) }, (_, k) => String.fromCodePoint(0xac00 + held.size + fresh.length + k));
                fresh.push(...letters);
                return letters.join("");
              };
              // With no text left on the sheet there is no place to write in: only undo still has something to do.
              if (Selection.findFrom(writer.state.doc.resolve(0), 1, true)) edits[pick(edits.length)]!(writer, pick, words);
              else undo(writer.state, (tr) => { writer.dispatch(tr); });
              const after = new Set(wordsOf(writer.state.doc).match(LETTER));
              for (const letter of fresh) if (after.has(letter)) held.set(letter, writer);
              for (const letter of before) if (!after.has(letter)) taken.add(letter);
            }
            for (const writer of writers) {
              if (pick(3) === 0) writer.reopen();
              await writer.push(pick(3) === 0);
              if (pick(3) === 0) writer.reopen();
              if (pick(2) === 0) await writer.pull();
            }
          }
          await settle(writers, server);
          if ((await agreement(writers, server, version)) !== "same") throw new Error("not one text");
          const recorded = new Set<string>();
          for (const { read } of server.segments) for (const event of read.events as EvidenceEventV4[]) {
            if (event.source === "import") sums.imports += 1;
            for (const letter of JSON.stringify(event.steps).match(LETTER) ?? []) recorded.add(letter);
          }
          for (const [letter, writer] of held) {
            const back = writer.returned.reduce((sum, { text }) => sum + text.split(letter).length - 1, 0);
            if (back > (writer.twice.has(letter) ? 2 : 1)) throw new Error(`${letter} is handed back ${back} times`);
            if (!recorded.has(letter) && back === 0 && !taken.has(letter)) throw new Error(`${letter} is gone`);
            sums.returned += back;
          }
          sums.typed += held.size;
        } catch (error) {
          wrong.push(`${seed}: ${(error as Error).message}`);
        }
        for (const writer of writers) writer.editor.destroy();
      }
      console.info(`v${version}: ${COLLISIONS} mixed, ${wrong.length} wrong`, JSON.stringify(sums));
      expect(wrong).toEqual([]);
      expect(sums.imports).toBeGreaterThan(0);
    }, 3_600_000);

    // IP-4, attack 15: with lost answers, pastes and a clock that goes back.
    it(`random collisions on schema v${version}: every character typed is recorded with its source and time, handed back, or taken away by its writer`, async () => {
      const wrong: string[] = [];
      const sums = { typed: 0, recorded: 0, returned: 0, lostAnswers: 0 };
      for (let i = 0; i < COLLISIONS; i++) {
        const pick = random(SEED + 500_000 + i);
        let clock = 1_800_000_000_000;
        const { server, writers } = await opening(version, 2 + pick(3), () => clock);
        const typed: Typed = new Map();
        const taken = new Set<string>();
        try {
          for (let turn = 0; turn < 4; turn++) {
            for (const writer of writers) for (let n = 1 + pick(4); n > 0; n--) {
              // Only forward for what is compared below: a clock that goes back is held at the last time, tested by itself (attack 11).
              clock += pick(2_000);
              tracked(writer, pick, typed, taken, clock);
            }
            for (const writer of writers) {
              const lost = pick(3) === 0;
              if (lost) sums.lostAnswers += 1;
              await writer.push(lost);
              if (pick(2) === 0) await writer.pull();
            }
          }
          await settle(writers, server);
          if ((await agreement(writers, server, version)) !== "same") throw new Error("not one text");
          const recorded = new Set<string>();
          for (const { read } of server.segments) for (const event of read.events as EvidenceEventV4[]) {
            const whose = read.sessionId.slice("sesija-".length);
            for (const letter of JSON.stringify(event.steps.filter((step) => "slice" in step)).match(/[\uac00-\ud7a3]/gu) ?? []) {
              const origin = typed.get(letter)!;
              if (recorded.has(letter)) continue;
              recorded.add(letter);
              if (origin.writer.name !== whose || origin.source !== event.source) throw new Error(`${letter} is recorded as ${whose}, ${event.source}`);
              const minute = new Date(Math.floor(origin.at / 60_000) * 60_000).toISOString();
              if (minute < read.observedStartedAt || minute > read.observedEndedAt) throw new Error(`${letter} is recorded in another minute`);
            }
          }
          const text = writers[0]!.state.doc.textContent;
          for (const [letter, { writer }] of typed) {
            const back = writer.returned.filter((item) => item.text.includes(letter)).length;
            if (back > 1 || (back === 1 && text.includes(letter))) throw new Error(`${letter} is handed back and in the work`);
            if (!recorded.has(letter) && back === 0 && !taken.has(letter)) throw new Error(`${letter} is gone`);
            sums.returned += back;
          }
          sums.typed += typed.size;
          sums.recorded += recorded.size;
        } catch (error) {
          wrong.push(`${SEED + 500_000 + i}: ${(error as Error).message}`);
        }
        for (const writer of writers) writer.editor.destroy();
      }
      console.info(`v${version}: ${COLLISIONS} collisions by character, ${wrong.length} wrong`, JSON.stringify(sums));
      expect(wrong).toEqual([]);
    }, 3_600_000);
  }
});
