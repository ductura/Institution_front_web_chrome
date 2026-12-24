// @vitest-environment node
// IP-1 (ductura/.github, docs/plan/reprodukcija-i-editor/ISTODOBNO-PISANJE.md): a trial, not a feature.
// Several headless editors write in one work with `prosemirror-collab`; an in-memory server takes
// only a segment that continues its last state, as the real one does. Invented text and ids only.
import { Editor } from "@tiptap/core";
import type { Node as PmNode } from "@tiptap/pm/model";
import { Plugin, TextSelection, type EditorState, type Transaction } from "@tiptap/pm/state";
import { DocAttrStep, ReplaceStep, Step } from "@tiptap/pm/transform";
import { collab, receiveTransaction, sendableSteps } from "prosemirror-collab";
import { describe, expect, it } from "vitest";

import { parseEditSteps, type EditStepV4 } from "../document/document/edit-step";
import { REVISION_ZERO_V4_SHA256, REVISION_ZERO_V5_SHA256, revisionZeroDocumentV4, revisionZeroDocumentV5 } from "../document/document/revision-zero";
import type { DocumentSource } from "../document/document/schema";
import { digestCanonicalDocumentV2, replayEvidenceSegmentsV2 } from "../document/forensics/evidence-replay-v2";
import type { EvidenceSegment } from "../document/forensics/evidence-segment-v2";
import type { JcsJsonValue } from "../document/forensics/jcs";
import { academicStepFormat, createBrowserAcademicReplayer, mapStepAtoms, unmarkInlineAtoms } from "../document/forensics/replay/edit-steps-versioned-browser-replayer";

import { CaptureError, EvidenceRecorder, type BuiltSegment, type CapturedChange } from "./capture";
import { V4_CORE_EXTENSIONS } from "./extensions-v4";
import { canonicalToTiptapV4, canonicalToTiptapV5, tiptapToCanonicalV4, tiptapToCanonicalV5 } from "./interop-v4";
import { createEditorExtensionsV4, createEditorExtensionsV5 } from "./schema";

type TrialVersion = 4 | 5;
const zeroOf = (version: TrialVersion) => (version === 5 ? revisionZeroDocumentV5() : revisionZeroDocumentV4()) as unknown as JcsJsonValue;

/** What the trial counts; none of these is an error by itself. */
type TrialCounts = {
  stale: number;
  segments: number;
  bytes: number;
  /** Own changes that changed nothing any more once moved over another writer's. */
  nothingLeft: number;
  /** Own changes the record could write only as one replacement of the changed range. */
  rewritten: number;
  /** Own changes the record could not write at all; taken back on the writer's sheet. */
  takenBack: number;
  /** Characters typed by a writer that never reached the work: the block under them was deleted. */
  lostChars: number;
  /** Characters another writer had already saved that a moved deletion took with it. */
  sweptChars: number;
};
const noCounts = (): TrialCounts => ({ stale: 0, segments: 0, bytes: 0, nothingLeft: 0, rewritten: 0, takenBack: 0, lostChars: 0, sweptChars: 0 });

/** The server's rule of today: a segment is taken only on the exact last state, else `stale_base`. */
class TrialServer {
  readonly segments: { segment: EvidenceSegment; sha256: string; author: string }[] = [];
  private documentHash: string;
  constructor(version: TrialVersion) {
    this.documentHash = version === 5 ? REVISION_ZERO_V5_SHA256 : REVISION_ZERO_V4_SHA256;
  }
  get revision() {
    return this.segments.length;
  }
  get head() {
    const last = this.segments.at(-1);
    return { predecessorSegmentHash: last?.sha256 ?? null, sequenceFrom: (last?.segment.sequenceTo ?? 0) + 1 };
  }
  commit(author: string, baseRevision: number, built: BuiltSegment): "committed" | "stale_base" {
    if (baseRevision !== this.revision) return "stale_base";
    const { segment } = built;
    if (segment.predecessorSegmentHash !== this.head.predecessorSegmentHash || segment.sequenceFrom !== this.head.sequenceFrom || segment.initialDocumentHash !== this.documentHash) {
      throw new Error("the segment does not continue the chain");
    }
    this.segments.push({ segment, sha256: built.sha256, author });
    this.documentHash = segment.finalDocumentHash;
    return "committed";
  }
}

const REMOTE = "trialRemote";

/** The editor's own plugins leave alone what came from others: they repair only what is typed here. */
function deafToRemote(plugin: Plugin): Plugin {
  const { appendTransaction, filterTransaction } = plugin.spec;
  if (!appendTransaction && !filterTransaction) return plugin;
  return new Plugin({
    ...plugin.spec,
    ...(appendTransaction && {
      appendTransaction: (trs: readonly Transaction[], old: EditorState, next: EditorState) =>
        trs.some((tr) => tr.getMeta(REMOTE)) ? null : appendTransaction.call(plugin, trs, old, next),
    }),
    ...(filterTransaction && {
      filterTransaction: (tr: Transaction, state: EditorState) => Boolean(tr.getMeta(REMOTE)) || filterTransaction.call(plugin, tr, state),
    }),
  });
}

/** One written step of the format as a ProseMirror step on `doc` (sources and the cover are document attributes). */
function editorStep(doc: PmNode, step: EditStepV4): Step {
  if (step.stepType === "sourceSet") {
    const sources = doc.attrs.sources as DocumentSource[];
    const known = sources.some(({ id }) => id === step.source.id);
    return new DocAttrStep("sources", known ? sources.map((s) => (s.id === step.source.id ? step.source : s)) : [...sources, step.source]);
  }
  if (step.stepType === "sourceRemove") return new DocAttrStep("sources", (doc.attrs.sources as DocumentSource[]).filter(({ id }) => id !== step.sourceId));
  if (step.stepType === "coverSet") return new DocAttrStep("cover", step.cover ?? null);
  const json: Record<string, unknown> = { ...step };
  delete json.removedSha256;
  if ("slice" in json) json.slice = mapStepAtoms(doc.type.schema, json.slice, true);
  return Step.fromJSON(doc.type.schema, json);
}

type Change = { at: number };
type Pending = { origin: Change; steps: Step[] };
const insertedChars = (step: Step) => (step instanceof ReplaceStep ? step.slice.content.textBetween(0, step.slice.content.size).length : 0);
const removedChars = (doc: PmNode, step: Step) => (step instanceof ReplaceStep ? doc.textBetween(step.from, step.to).length : 0);

/** One member's editor: the last confirmed document, and the changes the server has not confirmed yet. */
class TrialWriter {
  readonly editor: Editor;
  private readonly changes = new WeakMap<Transaction, Change>();
  private confirmed: PmNode;
  private revision = 0;
  private sent = 0;

  constructor(readonly name: string, private readonly version: TrialVersion, private readonly server: TrialServer, private readonly counts: TrialCounts, private readonly now: () => number) {
    const v5 = version === 5;
    this.editor = new Editor({
      element: null,
      extensions: v5 ? createEditorExtensionsV5() : createEditorExtensionsV4(),
      enableCoreExtensions: V4_CORE_EXTENSIONS,
      content: (v5 ? canonicalToTiptapV5(revisionZeroDocumentV5()) : canonicalToTiptapV4(revisionZeroDocumentV4())) as object,
    });
    const plugins = [...this.editor.extensionManager.plugins.map(deafToRemote), collab({ clientID: name })];
    this.editor.view.updateState(this.editor.state.reconfigure({ plugins }));
    this.confirmed = this.editor.state.doc;
    this.editor.on("transaction", ({ transaction, appendedTransactions }) => {
      if (transaction.getMeta(REMOTE)) return;
      const change = { at: this.now() };
      for (const tr of [transaction, ...appendedTransactions]) this.changes.set(tr, change);
    });
  }

  get state() {
    return this.editor.state;
  }
  dispatch(tr: Transaction) {
    this.editor.view.dispatch(tr);
  }

  /** The unconfirmed changes, each with all its steps (the ids the editor gave the new blocks among them). */
  private pending(): Pending[] {
    const sendable = sendableSteps(this.state);
    const out: Pending[] = [];
    sendable?.steps.forEach((step, i) => {
      const origin = this.changes.get(sendable.origins[i]!)!;
      const last = out.at(-1);
      if (last?.origin === origin) last.steps.push(step);
      else out.push({ origin, steps: [step] });
    });
    return out;
  }
  get waiting() {
    return sendableSteps(this.state) !== null;
  }

  /** Steps the server (or, with this writer's name, this writer) put into the work before our own unconfirmed ones. */
  private receive(steps: readonly Step[], from: string) {
    this.dispatch(receiveTransaction(this.state, steps, steps.map(() => from), { mapSelectionBackward: true }).setMeta(REMOTE, true).setMeta("addToHistory", false));
  }

  /** Puts others' segments into the sheet and moves our own changes over them. */
  pull(): void {
    const news = this.server.segments.slice(this.revision);
    if (news.length === 0) return;
    const steps: Step[] = [];
    let doc = this.confirmed;
    for (const { segment } of news) {
      for (const event of segment.events) {
        const parsed = parseEditSteps(academicStepFormat[this.version], event.steps);
        if (!parsed.ok) throw new Error(`unreadable segment: ${parsed.code}`);
        for (const written of parsed.steps as EditStepV4[]) {
          const step = editorStep(doc, written);
          doc = unmarkInlineAtoms(step.apply(doc).doc!);
          steps.push(step);
        }
      }
    }
    const before = this.measure(this.confirmed);
    this.receive(steps, "others");
    this.confirmed = doc;
    this.revision = this.server.revision;
    const after = this.measure(doc);
    this.counts.lostChars += Math.max(0, before.inserted - after.inserted);
    this.counts.sweptChars += Math.max(0, after.removed - before.removed);
  }
  private measure(from: PmNode) {
    let doc = from;
    let inserted = 0;
    let removed = 0;
    for (const step of this.pending().flatMap((change) => change.steps)) {
      inserted += insertedChars(step);
      removed += removedChars(doc, step);
      doc = step.apply(doc).doc!;
    }
    return { inserted, removed };
  }

  private captured({ origin, steps }: Pending, from: PmNode): CapturedChange {
    const docs: PmNode[] = [];
    let after = from;
    for (const step of steps) {
      docs.push(after);
      after = step.apply(after).doc!;
    }
    return { steps, docs, after, source: "editor", at: origin.at };
  }
  /** The same change as one replacement of the range that differs. */
  private asOneReplace(change: CapturedChange): CapturedChange {
    const before = change.docs[0]!;
    const start = before.content.findDiffStart(change.after.content)!;
    let { a, b } = before.content.findDiffEnd(change.after.content)!;
    const overlap = start - Math.min(a, b);
    if (overlap > 0) { a += overlap; b += overlap; }
    return { ...change, steps: [new ReplaceStep(start, a, change.after.slice(start, b))], docs: [before] };
  }
  private build(changes: readonly CapturedChange[]): Promise<BuiltSegment | null> {
    const recorder = new EvidenceRecorder(undefined, this.version);
    for (const change of changes) recorder.record(change);
    recorder.close();
    this.sent += 1;
    return recorder.takeSegment({
      documentId: "rad-izmisljeni", sessionId: `sesija-${this.name}`, segmentId: `${this.name}-${this.sent}`, evidenceProfileId: "profil-izmisljeni", ...this.server.head,
    });
  }

  /**
   * Closes a segment over the confirmed document and offers it. False once nothing waits.
   * A change that cannot be written is written as one replacement, and only then taken back.
   */
  async push(): Promise<boolean> {
    const pending = this.pending();
    if (pending.length === 0) return false;
    let doc = this.confirmed;
    const changes = pending.map((change) => {
      const captured = this.captured(change, doc);
      doc = captured.after;
      return captured;
    });
    const base = this.revision;
    let count = changes.length;
    let built: BuiltSegment | null = null;
    try {
      built = await this.build(changes);
    } catch (error) {
      if (!(error instanceof CaptureError)) throw error;
      count = 1;
      try {
        built = await this.build(changes.slice(0, 1));
      } catch {
        try {
          built = await this.build([this.asOneReplace(changes[0]!)]);
          this.counts.rewritten += 1;
        } catch {
          this.counts.takenBack += 1;
          const { steps, docs, after } = changes[0]!;
          const undo = steps.map((step, i) => step.invert(docs[i]!)).reverse();
          this.receive(steps, this.name);
          this.receive(undo, "others");
          if (undo.reduce((held, step) => step.apply(held).doc!, after).eq(this.confirmed)) return true;
          throw new Error("a change taken back left something behind");
        }
      }
    }
    const steps = pending.slice(0, count).flatMap((change) => change.steps);
    if (built === null) {
      this.counts.nothingLeft += 1;
      this.receive(steps, this.name);
      return true;
    }
    // One segment holds at most 30 s; the trial never waits that long.
    if (this.server.commit(this.name, base, built) === "stale_base") {
      this.counts.stale += 1;
      return true;
    }
    this.counts.segments += 1;
    this.counts.bytes += built.bytes.byteLength;
    this.receive(steps, this.name);
    this.confirmed = unmarkInlineAtoms(changes[count - 1]!.after);
    this.revision = this.server.revision;
    return true;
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
      writer.pull();
    }
    if (writers.every((writer) => !writer.waiting) && writers.every((writer) => { writer.pull(); return true; })) return;
  }
  throw new Error(`still waiting after 200 rounds at revision ${server.revision}`);
}

/** All editors hold one document, and the chain replays from the empty work to exactly that. */
async function agreement(writers: readonly TrialWriter[], server: TrialServer, version: TrialVersion): Promise<"same" | "editors_differ" | "replay_differs"> {
  const held = await Promise.all(writers.map((writer) => writer.digest()));
  if (new Set(held).size !== 1) return "editors_differ";
  const replayed = await replayEvidenceSegmentsV2(zeroOf(version), server.segments.map(({ segment }) => segment), createBrowserAcademicReplayer(version));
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
  for (const [i, text] of ["Prvi izmišljeni odlomak.", "Drugi odlomak o vrtu.", "Treći odlomak za kraj."].entries()) {
    if (i > 0) first.dispatch(first.state.tr.split(first.state.doc.content.size - 1));
    first.dispatch(first.state.tr.insertText(text, first.state.doc.content.size - 1));
  }
  await settle(trial.writers, trial.server);
  return trial;
}

type Edit = (writer: TrialWriter, pick: (below: number) => number) => void;
const place = (writer: TrialWriter, pick: (below: number) => number) => TextSelection.near(writer.state.doc.resolve(pick(writer.state.doc.content.size + 1))).from;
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
    expect(trial.counts).toMatchObject({ lostChars: 0, sweptChars: 0, takenBack: 0 });
  });

  // What the plan names as open (§3, items 6 and 7; §4). The editors agree and the replay is exact, but text is lost:
  // each of these is turned round by its own task, IP-8 and IP-9.
  it("known limit, IP-8: text typed into a paragraph another writer deleted is gone from the work", async () => {
    const trial = await opening(5, 2);
    const [ana, ivo] = trial.writers as [TrialWriter, TrialWriter];
    const second = ana.state.doc.child(0).nodeSize;
    ivo.dispatch(ivo.state.tr.insertText("važno", second + 5));
    ana.dispatch(ana.state.tr.delete(second, second + ana.state.doc.child(1).nodeSize));
    await ana.push();
    await settle(trial.writers, trial.server);
    expect(ivo.state.doc.textContent).not.toContain("važno");
    expect(trial.counts.lostChars).toBe(5);
    expect(await agreement(trial.writers, trial.server, 5)).toBe("same");
  });

  it("known limit, IP-9: of two sources added at once only one stays", async () => {
    const trial = await opening(5, 2);
    const [ana, ivo] = trial.writers as [TrialWriter, TrialWriter];
    ana.dispatch(ana.state.tr.setDocAttribute("sources", [source("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", "Prva izmišljena")]));
    ivo.dispatch(ivo.state.tr.setDocAttribute("sources", [source("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", "Druga izmišljena")]));
    await settle(trial.writers, trial.server);
    expect((ana.state.doc.attrs.sources as { title: string }[]).map(({ title }) => title)).toEqual(["Druga izmišljena"]);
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

  it("known limit, IP-3: Enter at the start of a paragraph whose kind another writer changes is taken back", async () => {
    const trial = await opening(5, 2);
    const [ana, ivo] = trial.writers as [TrialWriter, TrialWriter];
    ivo.dispatch(ivo.state.tr.split(1));
    ana.dispatch(ana.state.tr.setBlockType(1, 1, ana.state.schema.nodes.heading!, { level: 1 }));
    await ana.push();
    await settle(trial.writers, trial.server);
    expect(trial.counts.takenBack).toBe(1);
    expect(ivo.state.doc.childCount).toBe(3);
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
      const text = "Izmišljena rečenica o vrtu i vodi za ovaj pokus. ".repeat(13).trim();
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
            writer.pull();
            push.push(b - a);
            pull.push(performance.now() - b);
          }
        }
      }
      for (const writer of writers) writer.pull();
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
  }
});
