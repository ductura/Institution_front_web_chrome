// @vitest-environment node
// IP-4: one test for each attack of the plan (Ductus#2083, c.8050531133) and each condition of its review. Invented text and ids only.
import { Editor } from "@tiptap/core";
import { redo, undo } from "@tiptap/pm/history";
import { Fragment, Slice, type Node as PmNode } from "@tiptap/pm/model";
import { Plugin, type Transaction } from "@tiptap/pm/state";
import { ReplaceStep, Step, type Mappable } from "@tiptap/pm/transform";
import { sendableSteps } from "prosemirror-collab";
import { afterEach, describe, expect, it } from "vitest";

import { digestCanonicalDocumentV2, replayEvidenceSegmentsV2 } from "../document/forensics/evidence-replay-v2";
import type { EvidenceEventV4, EvidenceSegment } from "../document/forensics/evidence-segment-v2";
import type { JcsJsonValue } from "../document/forensics/jcs";
import { createBrowserAcademicReplayer, unmarkInlineAtoms } from "../document/forensics/replay/edit-steps-versioned-browser-replayer";
import { EvidenceRecorder, type BuiltSegment } from "./capture";
import { computeInThread, replayerFor, type EvidenceCompute } from "./evidence-compute";
import { V4_CORE_EXTENSIONS } from "./extensions-v4";
import { foreignPart, isForeign, receiveForeignSteps, simultaneousPlugins } from "./foreign-steps";
import { tiptapToCanonicalV4, tiptapToCanonicalV5 } from "./interop-v4";
import { budgetedPause, type MainThreadPause } from "./main-thread-pause";
import { createEditorExtensionsV4, createEditorExtensionsV5 } from "./schema";
import { NO_OBSERVATION, asAiTransfer, changeOrigin, recordWithSource, type ChangeOrigin, type SourceObservation } from "./source";
import { RepairRuns } from "./storable-input";
import type { StoredChange } from "./stored-words";
import { UnsentChanges, type KeptChanges, type Shipment } from "./unsent-changes";

const ID = (letter: string) => `${letter.repeat(8)}-0000-4000-8000-${letter.repeat(12)}`;
const paragraph = (letter: string, text: string) => ({ type: "paragraph", attrs: { nodeId: ID(letter) }, content: [{ type: "text", text }] });
const WORK = { type: "doc", content: [paragraph("a", "Prvi odlomak."), paragraph("b", "Drugi odlomak."), paragraph("c", "Treći odlomak.")] };
const TABLE = { rows: [["a", "b"]], header: true, stripes: false, landscape: false, title: null, source: null, headerFill: null, cellFills: null, merges: null, nodeId: null };
const NOON = Date.parse("2026-11-20T12:00:00.000Z");
const IMPORT = { importId: ID("1"), importManifestSha256: "1".repeat(64) };
const TRANSFER = { aiTransferId: ID("2"), aiTransferSha256: "2".repeat(64) };

const open: Editor[] = [];
afterEach(() => { for (const editor of open.splice(0)) editor.destroy(); });

/** The server: takes a segment only on its last state, and knows a key it has taken. */
class Server {
  readonly stored: { revision: number; segment: Uint8Array; hash: string }[] = [];
  private readonly keys = new Map<string, number>();
  commit(shipment: Shipment): { status: "accepted"; revision: number } | { status: "stale_base" } {
    const known = this.keys.get(shipment.clientTransactionId);
    if (known !== undefined) return { status: "accepted", revision: known };
    if (shipment.baseRevision !== this.stored.length) return { status: "stale_base" };
    const revision = this.stored.length + 1;
    this.stored.push({ revision, segment: shipment.segment, hash: shipment.segmentHash });
    this.keys.set(shipment.clientTransactionId, revision);
    return { status: "accepted", revision };
  }
  get segments(): EvidenceSegment[] {
    return this.stored.map(({ segment }) => JSON.parse(new TextDecoder().decode(segment)) as EvidenceSegment);
  }
  get events(): EvidenceEventV4[] {
    return this.segments.flatMap(({ events }) => events as EvidenceEventV4[]);
  }
}

function writer(name: string, server: Server, content: object = WORK, pause?: MainThreadPause, compute?: EvidenceCompute, version: 4 | 5 = 5, base: Pick<UnsentChanges["base"], "revision" | "head"> = { revision: 0, head: { predecessorSegmentHash: null, sequenceFrom: 1 } }) {
  const editor = new Editor({ element: null, enableCoreExtensions: V4_CORE_EXTENSIONS, content, extensions: version === 5 ? createEditorExtensionsV5() : createEditorExtensionsV4() });
  open.push(editor);
  editor.view.updateState(editor.state.reconfigure({ plugins: simultaneousPlugins(editor.extensionManager.plugins, name) }));
  let made = 0;
  const unsent = new UnsentChanges(editor, version, base.revision, base.head,
    { documentId: "rad", sessionId: `sesija-${name}`, evidenceProfileId: "profil" }, () => `${name}-${made += 1}`, pause, compute);
  const clock = { now: NOON };
  let origin: Partial<ChangeOrigin> = {};
  editor.on("transaction", ({ transaction, appendedTransactions }: { transaction: Transaction; appendedTransactions: Transaction[] }) => {
    if (!isForeign(transaction)) unsent.note([transaction, ...appendedTransactions], { source: "editor", at: clock.now, alone: origin.aiTransfer !== undefined || origin.studioImport !== undefined, ...origin });
  });
  const edit = (change: (tr: Transaction) => Transaction, from: Partial<ChangeOrigin> = {}) => {
    origin = from;
    editor.view.dispatch(change(editor.state.tr));
    origin = {};
  };
  const pull = () => unsent.receive(server.stored);
  /** Sends until nothing waits; what others saved is taken in between. */
  const settle = async () => {
    for (let round = 0; round < 50; round++) {
      expect(await pull()).toBe("received");
      const shipment = await unsent.next();
      if (shipment === null) { if (!unsent.waiting) return; continue; }
      unsent.answered(shipment.clientTransactionId, server.commit(shipment));
    }
    throw new Error("still waiting");
  };
  return { editor, unsent, clock, edit, pull, settle, version, type: (text: string, pos: number) => edit((tr) => tr.insertText(text, pos)), doc: () => editor.state.doc, text: () => editor.state.doc.textBetween(0, editor.state.doc.content.size, "|") };
}
type Writer = ReturnType<typeof writer>;
const pair = () => { const server = new Server(); return { server, ana: writer("ana", server), ivo: writer("ivo", server) }; };
/** The place `offset` letters into the block `index`. */
const at = (doc: PmNode, index: number, offset = 0) => { let pos = 1; for (let i = 0; i < index; i++) pos += doc.child(i).nodeSize; return pos + offset; };
const removeBlock = (person: Writer, index: number) => person.edit((tr) => { const from = at(tr.doc, index) - 1; return tr.delete(from, from + tr.doc.child(index).nodeSize); });
const digest = async (doc: PmNode, version: 4 | 5 = 5) => {
  const out = (version === 5 ? tiptapToCanonicalV5 : tiptapToCanonicalV4)(unmarkInlineAtoms(doc).toJSON());
  if (!out.ok) throw new Error("no valid work");
  return (await digestCanonicalDocumentV2(out.doc as unknown as JcsJsonValue)).sha256;
};
/** Everyone holds one document, and it is the one the record ends in. */
const agree = async (server: Server, ...people: Writer[]) => {
  for (const { doc, version } of people) expect(await digest(doc(), version)).toBe(server.segments.at(-1)!.finalDocumentHash);
};
const texts = (event: EvidenceEventV4) => JSON.stringify(event.steps).match(/"text":"[^"]*"/g)?.map((part) => part.slice(8, -1)).join("") ?? "";

describe("one writer", () => {
  it("1: segments are byte for byte those of today's recorder, whatever the changes came from", async () => {
    const server = new Server();
    const { editor, clock, unsent } = writer("ana", server);
    const today = new EvidenceRecorder(undefined, 5);
    let seen: SourceObservation = NO_OBSERVATION;
    editor.on("transaction", ({ transaction, appendedTransactions }: { transaction: Transaction; appendedTransactions: Transaction[] }) => {
      const all = [transaction, ...appendedTransactions];
      if (!all.some((tr) => tr.docChanged)) return;
      recordWithSource(today, all, seen, clock.now);
      unsent.note(all, changeOrigin(all, seen, clock.now));
    });
    const edit = (change: (tr: Transaction) => Transaction, wait = 700) => { editor.view.dispatch(change(editor.state.tr)); clock.now += wait; };
    const paste = (text: string, pasted: SourceObservation["pasted"]) => {
      seen = { ...NO_OBSERVATION, clipboard: "paste", pasted };
      edit((tr) => tr.insertText(text, 5).setMeta("paste", true).setMeta("uiEvent", "paste"));
      seen = NO_OBSERVATION;
    };
    edit((tr) => tr.insertText("Uvod. ", 1));
    edit((tr) => tr.split(5));
    // Two pastes in a row are two events, each with its own claim.
    paste("prvo", { kind: "external", external: "word" });
    paste("drugo", { kind: "external", external: "word" });
    paste("treće", { kind: "ductura-document", refId: ID("3") });
    paste("četvrto", undefined);
    // An assistant's text is one event even between typing whose source is the same.
    edit((tr) => tr.insertText("prije", 5), 100);
    edit((tr) => asAiTransfer(tr.insertText("prijedlog", 5), null), 100);
    edit((tr) => tr.insertText("poslije", 5));
    edit((tr) => tr.insertText("tipkano", 5), 90_000);
    edit((tr) => tr.setNodeMarkup(0, tr.doc.type.schema.nodes.heading, { level: 1, nodeId: ID("a") }));
    edit((tr) => tr.insertText("kraj", 5));
    today.close();
    for (let from = 1, last: BuiltSegment | null = null, made = 1; ; made += 1) {
      const shipment = await unsent.next();
      const built: BuiltSegment | null = await today.takeSegment({ documentId: "rad", sessionId: "sesija-ana", evidenceProfileId: "profil", segmentId: `ana-${made}`, sequenceFrom: from, predecessorSegmentHash: last?.sha256 ?? null });
      expect([shipment?.segment, shipment?.document, shipment?.timing]).toEqual([built?.bytes, built?.document, built?.timing]);
      if (shipment === null || built === null) break;
      unsent.answered(shipment.clientTransactionId, server.commit(shipment));
      from = built.segment.sequenceTo + 1;
      last = built;
    }
    expect(server.stored).toHaveLength(2);
    expect(server.events.filter(({ source }) => source === "paste").map(texts)).toEqual(["prvo", "drugo", "treće", "četvrto"]);
    expect(today.pendingEvents).toBe(0);
  });

  it("10: more than 30 s goes in several segments, each confirming exactly its own steps", async () => {
    const server = new Server();
    const ana = writer("ana", server);
    for (let i = 0; i < 5; i++) { ana.type(String(i), 1 + i); ana.clock.now += 20_000; }
    const sizes: number[] = [];
    for (let shipment = await ana.unsent.next(); shipment; shipment = await ana.unsent.next()) {
      sizes.push(shipment.steps);
      ana.unsent.answered(shipment.clientTransactionId, server.commit(shipment));
    }
    expect(sizes).toEqual([2, 2, 1]);
    await agree(server, ana);
  });

  it("12: what a boundary parts stays parted, also when the change right before it goes", async () => {
    const { server, ana, ivo } = pair();
    ana.type("prije ", at(ana.doc(), 0));
    ana.type("nestaje", at(ana.doc(), 1, 3));
    ana.unsent.seal();
    ana.type("poslije ", at(ana.doc(), 2));
    removeBlock(ivo, 1);
    await ivo.settle();
    await ana.settle();
    expect(server.segments.slice(1).map(({ events }) => (events as EvidenceEventV4[]).map(texts))).toEqual([["prije "], ["poslije "]]);
  });
});

describe("a shipment stays frozen until it is answered", () => {
  it("2: without an answer the same key and bytes go again, and new typing waits for the next one", async () => {
    const { server, ana } = pair();
    ana.type("prvo ", 1);
    const first = (await ana.unsent.next())!;
    const copy = structuredClone(first);
    ana.type("drugo ", 6);
    for (const status of ["transport_error", "rate_limited", "pending_signature", "unverified_receipt", "unauthenticated"]) {
      ana.unsent.answered(first.clientTransactionId, { status });
      expect(await ana.unsent.next()).toBe(first);
    }
    // It can be stored as it is (IP-5), and nothing touched it.
    expect(copy).toEqual(first);
    expect(Object.keys(copy).sort()).toEqual(["baseRevision", "clientTransactionId", "document", "segment", "segmentHash", "segmentId", "sequenceTo", "steps", "timing"]);
    ana.unsent.answered(first.clientTransactionId, server.commit(first));
    const second = (await ana.unsent.next())!;
    expect(second.clientTransactionId).not.toBe(first.clientTransactionId);
    expect(second.baseRevision).toBe(1);
    ana.unsent.answered(second.clientTransactionId, server.commit(second));
    expect(server.events.map(texts)).toEqual(["prvo ", "drugo "]);
    await agree(server, ana);
  });

  it.each(["stale_base", "chain_conflict", "not_continuous"])("a stale base (%s) makes a new segment under a new id and key, only once the others' came", async (status) => {
    const { server, ana, ivo } = pair();
    ana.type("Ana ", 1);
    const first = (await ana.unsent.next())!;
    ivo.type("Ivo ", at(ivo.doc(), 2));
    await ivo.settle();
    ana.unsent.answered(first.clientTransactionId, { status });
    expect(await ana.unsent.next()).toBeNull();
    expect(await ana.pull()).toBe("received");
    const second = (await ana.unsent.next())!;
    expect([second.segmentId === first.segmentId, second.clientTransactionId === first.clientTransactionId, second.baseRevision]).toEqual([false, false, 1]);
    // A late answer to the old key says nothing about the new shipment.
    for (const late of [{ status: "stale_base" }, { status: "invalid" }, { status: "accepted", revision: 1 }]) ana.unsent.answered(first.clientTransactionId, late);
    expect(await ana.unsent.next()).toBe(second);
    await ana.settle();
    await ivo.settle();
    await agree(server, ana, ivo);
  });

  it.each(["invalid", "invalid_document", "too_large", "txid_reused", "not_found", "nešto nepoznato"])("a lasting refusal (%s) is named, and nothing is made again in a circle", async (status) => {
    const { ana } = pair();
    ana.type("Ana ", 1);
    const first = (await ana.unsent.next())!;
    ana.unsent.answered(first.clientTransactionId, { status });
    expect(ana.unsent.refused).toBe(status);
    expect(await ana.unsent.next()).toBeNull();
    expect([ana.unsent.waiting, ana.text().startsWith("Ana ")]).toEqual([true, true]);
  });

  it("5: another writer's change that comes while it is on its way waits for the answer", async () => {
    const { server, ana, ivo } = pair();
    ivo.type("Ivo ", at(ivo.doc(), 2));
    await ivo.settle();
    ana.type("Ana ", 1);
    const first = (await ana.unsent.next())!;
    const before = ana.doc();
    expect(await ana.pull()).toBe("waiting");
    expect([await ana.unsent.next(), ana.doc()]).toEqual([first, before]);
    ana.unsent.answered(first.clientTransactionId, server.commit(first));
    await ana.settle();
    await ivo.settle();
    await agree(server, ana, ivo);
  });

  it.each(["the list first", "the answer first"])("3: stored but the answer was lost, %s: only confirmed, never written twice", async (order) => {
    const { server, ana, ivo } = pair();
    ana.type("jednom ", 1);
    const first = (await ana.unsent.next())!;
    ana.type("kasnije ", at(ana.doc(), 1));
    server.commit(first);
    ivo.type("Ivo ", at(ivo.doc(), 2));
    await ivo.settle();
    const answer = () => ana.unsent.answered(first.clientTransactionId, server.commit(first));
    if (order === "the answer first") answer();
    expect(await ana.pull()).toBe("received");
    answer();
    expect(ana.text().match(/jednom/g)).toHaveLength(1);
    await ana.settle();
    await ivo.settle();
    expect(server.events.map(texts)).toEqual(["jednom ", "Ivo ", "kasnije "]);
    await agree(server, ana, ivo);
  });

  it("an answer that says it was stored elsewhere than on its base is thrown, not believed", async () => {
    const { ana } = pair();
    ana.type("Ana ", 1);
    const { clientTransactionId } = (await ana.unsent.next())!;
    expect(() => ana.unsent.answered(clientTransactionId, { status: "accepted", revision: 5 })).toThrow("another base");
    expect(ana.unsent.waiting).toBe(true);
  });

  it("while the sheet holds changes back (an isolated edit) nothing goes, comes or is lost", async () => {
    const { server, ana, ivo } = pair();
    let held = false;
    const hold = new Plugin({ filterTransaction: (tr) => !held || !tr.docChanged });
    ana.editor.view.updateState(ana.editor.state.reconfigure({ plugins: [...ana.editor.state.plugins.map((plugin) => (plugin.spec.appendTransaction ? withoutRepair(plugin) : plugin)), hold] }));
    ana.edit((tr) => tr.insert(tr.doc.content.size, tr.doc.type.schema.nodeFromJSON(paragraph("a", "nezapisivo"))));
    held = true;
    const before = ana.doc();
    expect(await ana.unsent.next()).toBeNull();
    ivo.type("Ivo ", 1);
    await ivo.settle();
    expect(await ana.pull()).toBe("waiting");
    expect([ana.doc(), ana.unsent.waiting, ana.unsent.takeReturned()]).toEqual([before, true, []]);
    held = false;
    await ana.settle();
    expect(ana.unsent.takeReturned().map(({ text }) => text)).toEqual(["nezapisivo"]);
    await agree(server, ana, ivo);
  });

  it("3: stored, though the answer said the base was stale: still known as this writer's own", async () => {
    const { server, ana, ivo } = pair();
    ana.type("jednom ", 1);
    const first = (await ana.unsent.next())!;
    server.commit(first);
    ivo.type("Ivo ", at(ivo.doc(), 2));
    await ivo.settle();
    ana.unsent.answered(first.clientTransactionId, { status: "stale_base" });
    await ana.settle();
    expect(ana.text().match(/jednom/g)).toHaveLength(1);
    expect(server.events.map(texts)).toEqual(["jednom ", "Ivo "]);
    await agree(server, ana, ivo);
  });

  it("4: another's segment under my segment id is not mine", async () => {
    const server = new Server();
    const [ana, twin] = [writer("ana", server), writer("ana", server)];
    ana.type("moje ", 1);
    twin.type("tuđe ", at(twin.doc(), 1));
    const mine = (await ana.unsent.next())!;
    const theirs = (await twin.unsent.next())!;
    expect(mine.segmentId).toBe(theirs.segmentId);
    server.commit(theirs);
    expect(await ana.pull()).toBe("waiting");
    ana.unsent.answered(mine.clientTransactionId, server.commit(mine));
    await ana.settle();
    expect(server.events.map(texts)).toEqual(["tuđe ", "moje "]);
    await agree(server, ana);
  });

  it("refuses segments that skip a revision or do not continue the confirmed one, and changes nothing", async () => {
    const { server, ana, ivo } = pair();
    ivo.type("x", 1);
    await ivo.settle();
    ivo.type("y", 1);
    await ivo.settle();
    const [first, second] = server.stored;
    const before = ana.doc();
    expect(await ana.unsent.receive([second!])).toBe("refused");
    expect(await ana.unsent.receive([{ ...second!, revision: 1 }])).toBe("refused");
    expect(await ana.unsent.receive([{ ...first!, revision: 2 }])).toBe("refused");
    const elsewhere = pair();
    elsewhere.ivo.type("x", 2);
    await elsewhere.ivo.settle();
    elsewhere.ivo.type("y", 1);
    await elsewhere.ivo.settle();
    // Same work, same places in the order, another segment before it.
    expect(await ana.unsent.receive([first!, elsewhere.server.stored[1]!])).toBe("refused");
    expect(await ana.unsent.receive([{ revision: 1, segment: first!.segment.slice(1) }])).toBe("refused");
    expect(ana.doc()).toBe(before);
    expect(await ana.pull()).toBe("received");
  });
});

describe("where a change came from stays with it", () => {
  const PASTE = { kind: "external", external: "word" } as unknown as ChangeOrigin["paste"];
  const sources: [string, Partial<ChangeOrigin>, object][] = [
    ["a paste", { source: "paste", paste: PASTE }, { source: "paste", pasteExternal: "word" }],
    ["an assistant's text", { source: "paste", aiTransfer: TRANSFER }, { source: "ai-transfer", ...TRANSFER }],
    ["an import", { source: "paste", studioImport: IMPORT }, { source: "import", ...IMPORT }],
  ];
  it.each(sources)("6: %s keeps its event, link and minute while others write before, around and over it", async (_name, origin, written) => {
    const { server, ana, ivo } = pair();
    ana.type("tipkano ", 1);
    ana.clock.now += 60_000;
    ana.edit((tr) => tr.insertText("doneseno", at(tr.doc, 1, 3)), origin);
    ana.clock.now += 60_000;
    ana.type(" nastavak", at(ana.doc(), 1, 11));
    for (const place of [[0, 0], [1, 2], [1, 5], [2, 1]] as const) {
      const shipment = (await ana.unsent.next())!;
      ivo.type("Ivo", at(ivo.doc(), place[0], place[1]));
      await ivo.settle();
      ana.unsent.answered(shipment.clientTransactionId, server.commit(shipment));
      expect(await ana.pull()).toBe("received");
    }
    await ana.settle();
    await ivo.settle();
    const mine = server.segments.filter(({ sessionId }) => sessionId === "sesija-ana").flatMap(({ events, observedStartedAt }) => (events as EvidenceEventV4[]).map((event) => ({ event, observedStartedAt })));
    expect(mine.map(({ event, observedStartedAt }) => [texts(event), observedStartedAt])).toEqual([
      ["tipkano ", "2026-11-20T12:00:00.000Z"], ["doneseno", "2026-11-20T12:01:00.000Z"], [" nastavak", "2026-11-20T12:02:00.000Z"]]);
    expect(mine[1]!.event).toMatchObject(written);
    expect(mine[0]!.event.source).toBe("editor");
    await agree(server, ana, ivo);
  });

  it("7: typing in a paragraph another deleted is returned with its source, link, minute and place", async () => {
    const { server, ana, ivo } = pair();
    ana.type("u", at(ana.doc(), 1, 5));
    ana.type("tipkano", at(ana.doc(), 1, 6));
    ana.edit((tr) => tr.insertText("prijedlog", at(tr.doc, 1, 0)), { source: "paste", aiTransfer: TRANSFER });
    removeBlock(ivo, 1);
    await ivo.settle();
    await ana.settle();
    const pos = at(ana.doc(), 1) - 1;
    expect(ana.unsent.takeReturned()).toEqual([
      { text: "prijedlog", origin: { source: "paste", at: NOON, alone: true, aiTransfer: TRANSFER }, pos },
      { text: "utipkano", origin: { source: "editor", at: NOON, alone: false }, pos },
    ]);
    expect(ana.unsent.takeReturned()).toEqual([]);
    // Nothing of the assistant's text is in the work, so its transfer stays free.
    expect(server.events).toHaveLength(1);
    await agree(server, ana, ivo);
  });

  it("7: two pastes side by side are returned as two, each with its own claim", async () => {
    const { ana, ivo } = pair();
    const claims = [{ kind: "external", external: "word" }, { kind: "ductura-document", refId: ID("3") }] as const;
    claims.forEach((paste, i) => ana.edit((tr) => tr.insertText(["prvo", "drugo"][i]!, at(tr.doc, 1, 5 + 4 * i)), { source: "paste", paste, alone: true }));
    removeBlock(ivo, 1);
    await ivo.settle();
    await ana.settle();
    expect(ana.unsent.takeReturned().map(({ text, origin }) => [text, origin.paste])).toEqual([["prvo", claims[0]], ["drugo", claims[1]]]);
  });

  it("7: text moved into a paragraph another deleted is returned, though it is gone from both places", async () => {
    const { server, ana, ivo } = pair();
    ana.edit((tr) => { const from = at(tr.doc, 0); const word = tr.doc.textBetween(from, from + 4); return tr.insertText(word, at(tr.doc, 1, 5)).delete(from, from + 4); });
    removeBlock(ivo, 1);
    await ivo.settle();
    await ana.settle();
    expect(ana.text()).toBe(" odlomak.|Treći odlomak.");
    expect(ana.unsent.takeReturned().map(({ text }) => text)).toEqual(["Prvi"]);
    await ivo.settle();
    await agree(server, ana, ivo);
  });

  it("7: only what still stood is returned: letters the writer took back are not", async () => {
    const { ana, ivo } = pair();
    ana.type("abcdef", at(ana.doc(), 1, 5));
    ana.edit((tr) => tr.delete(at(tr.doc, 1, 7), at(tr.doc, 1, 9)));
    removeBlock(ivo, 1);
    await ivo.settle();
    await ana.settle();
    expect(ana.unsent.takeReturned().map(({ text }) => text)).toEqual(["abef"]);
  });

  it("7: words in a table of another's deleted block are returned too", async () => {
    const { server, ana, ivo } = pair();
    ana.edit((tr) => tr.insert(at(tr.doc, 1) - 1, tr.doc.type.schema.nodes.table!.create(TABLE)));
    await ana.settle();
    await ivo.settle();
    ana.edit((tr) => tr.setNodeAttribute(at(tr.doc, 1) - 1, "rows", [["novo", "b"]]));
    removeBlock(ivo, 1);
    await ivo.settle();
    await ana.settle();
    expect(ana.unsent.takeReturned().map(({ text }) => text)).toEqual(["novo\nb"]);
    await ivo.settle();
    await agree(server, ana, ivo);
  });

  it("6: an import that lost one of its steps goes whole, with what was typed in it since, and is never written in part", async () => {
    const { server, ana, ivo } = pair();
    ana.type("prije ", 1);
    ana.edit((tr) => tr.insertText("Uvoz u drugi", at(tr.doc, 1, 5)).insertText("uvoz u treći", at(tr.doc, 2, 5)), { source: "paste", studioImport: IMPORT });
    ana.type(" dopisano", at(ana.doc(), 2, 9));
    ana.type("poslije ", at(ana.doc(), 0));
    removeBlock(ivo, 1);
    await ivo.settle();
    await ana.settle();
    const returned = ana.unsent.takeReturned();
    expect(returned.filter(({ origin }) => origin.studioImport).map(({ text }) => text).join("")).toContain("Uvoz u drugi");
    expect(returned.map(({ text }) => text).join("|")).toMatch(/uvoz/);
    expect(returned.map(({ text }) => text).join("|")).toContain(" dopisano");
    expect(ana.text()).toBe("poslije prije Prvi odlomak.|Treći odlomak.");
    expect(server.events.some(({ source }) => source === "import")).toBe(false);
    await ivo.settle();
    await agree(server, ana, ivo);
  });
});

describe("a change that cannot go", () => {
  it("8: one that changes nothing goes without a segment: alone, first, between and last", async () => {
    const { server, ana } = pair();
    const nothing = () => ana.edit((tr) => tr.setNodeMarkup(0, undefined, tr.doc.child(0).attrs));
    nothing();
    expect(await ana.unsent.next()).toBeNull();
    expect(ana.unsent.waiting).toBe(false);
    nothing();
    ana.type("a", 1);
    nothing();
    ana.type("b", 2);
    const shipment = (await ana.unsent.next())!;
    // Four changes were made and two events written: the count is of steps.
    expect([shipment.steps, (server.commit(shipment), server.events.flatMap(({ steps }) => steps).length)]).toEqual([4, 2]);
    ana.unsent.answered(shipment.clientTransactionId, { status: "accepted", revision: 1 });
    nothing();
    await ana.settle();
    expect([ana.unsent.waiting, server.stored.length]).toEqual([false, 1]);
    await agree(server, ana);
  });

  it("9: one the record cannot hold is taken off and returned; those before and after it are saved", async () => {
    const { server, ana, ivo } = pair();
    ana.type("prije ", 1);
    ana.clock.now += 1_000;
    // A block under an id another block has: the format takes no such document.
    ana.editor.view.updateState(ana.editor.state.reconfigure({ plugins: ana.editor.state.plugins.map((plugin) => (plugin.spec.appendTransaction ? withoutRepair(plugin) : plugin)) }));
    ana.edit((tr) => tr.insert(tr.doc.content.size, tr.doc.type.schema.nodeFromJSON(paragraph("a", "nezapisivo"))));
    ana.clock.now += 1_000;
    ana.type("u njemu ", at(ana.doc(), 3));
    ana.type("poslije ", at(ana.doc(), 1));
    await ana.settle();
    await ivo.settle();
    expect(server.events.map(texts)).toEqual(["prije ", "poslije "]);
    expect(ana.unsent.takeReturned().map(({ text }) => text)).toEqual(["u njemu nezapisivo"]);
    expect(ana.text()).toBe("prije Prvi odlomak.|poslije Drugi odlomak.|Treći odlomak.");
    await agree(server, ana, ivo);
  });

  it("9: typed in one go with one the record cannot hold, it is saved and only that one is returned", async () => {
    const { server, ana } = pair();
    ana.editor.view.updateState(ana.editor.state.reconfigure({ plugins: ana.editor.state.plugins.map((plugin) => (plugin.spec.appendTransaction ? withoutRepair(plugin) : plugin)) }));
    ana.type("u jednom ", 1);
    ana.edit((tr) => tr.insert(tr.doc.content.size, tr.doc.type.schema.nodeFromJSON(paragraph("a", "nezapisivo"))));
    ana.type("potezu ", 10);
    await ana.settle();
    expect(server.events.map(texts).join("")).toBe("u jednom potezu ");
    expect(ana.unsent.takeReturned().map(({ text }) => text)).toEqual(["nezapisivo"]);
    await agree(server, ana);
  });

  it("9: a change that did nothing, right before one the record cannot hold, does not pass it off as saved", async () => {
    const { server, ana } = pair();
    ana.editor.view.updateState(ana.editor.state.reconfigure({ plugins: ana.editor.state.plugins.map((plugin) => (plugin.spec.appendTransaction ? withoutRepair(plugin) : plugin)) }));
    ana.edit((tr) => tr.setNodeMarkup(0, undefined, tr.doc.child(0).attrs));
    ana.edit((tr) => tr.insert(tr.doc.content.size, tr.doc.type.schema.nodeFromJSON(paragraph("a", "nezapisivo"))));
    ana.type("poslije ", 1);
    await ana.settle();
    expect(ana.unsent.takeReturned().map(({ text }) => text)).toEqual(["nezapisivo"]);
    expect(server.events.map(texts)).toEqual(["poslije "]);
    await agree(server, ana);
  });


  it("9: one whose steps have no written form is written as one replacement of what it changed, with its source and its minute", async () => {
    const { server, ana, ivo } = pair();
    ana.edit((tr) => tr.insert(at(tr.doc, 1) - 1, tr.doc.type.schema.nodes.table!.create(TABLE)));
    await ana.settle();
    await ivo.settle();
    ana.clock.now += 60_000;
    ana.edit((tr) => tr.setNodeAttribute(at(tr.doc, 1) - 1, "rows", [["novo", "b"]]), { source: "paste" });
    ivo.type("tuđe ", 1);
    await ivo.settle();
    await ana.settle();
    await ivo.settle();
    expect(ana.unsent.takeReturned()).toEqual([]);
    expect(ivo.doc().child(1).attrs.rows).toEqual([["novo", "b"]]);
    const last = server.events.at(-1)! as unknown as { source: string; steps: { stepType: string }[] };
    expect([last.source, last.steps.map(({ stepType }) => stepType)]).toEqual(["paste", ["replace"]]);
    await agree(server, ana, ivo);
  });

  it("9: when that replacement would hold another's text, nothing of it is written and the text is returned", async () => {
    const { server, ana, ivo } = pair();
    ana.edit((tr) => tr.insert(at(tr.doc, 1) - 1, tr.doc.type.schema.nodes.table!.create(TABLE)));
    await ana.settle();
    await ivo.settle();
    ivo.type("Ivino ", at(ivo.doc(), 2));
    await ivo.settle();
    await ana.settle();
    const events = server.events.length;
    // One change on both sides of Ivo's words: the table before them, and the paragraph after them.
    ana.edit((tr) => tr.setNodeAttribute(at(tr.doc, 1) - 1, "rows", [["novo", "b"]]).insertText("moje ", at(tr.doc, 3)));
    ana.type("poslije ", 1);
    await ana.settle();
    await ivo.settle();
    expect(server.events.slice(events).map(texts)).toEqual(["poslije "]);
    expect(ana.unsent.takeReturned().map(({ text }) => text)).toEqual(["novo\nb", "moje "]);
    expect(ana.text()).toContain("Ivino Drugi odlomak.");
    await agree(server, ana, ivo);
  });

  it("6: an import of whole blocks or into a split paragraph goes with its link, and what is typed after it goes too", async () => {
    for (const version of [4, 5] as const) for (const how of ["blocks", "split", "after the last"] as const) {
      const server = new Server();
      const ana = writer("ana", server, WORK, undefined, undefined, version);
      const ivo = writer("ivo", server, WORK, undefined, undefined, version);
      const { paragraph: p, table } = ana.editor.schema.nodes;
      const text = (words: string) => p!.create(null, ana.editor.schema.text(words));
      ana.edit((tr) => {
        if (how === "split") return tr.split(at(tr.doc, 1, 6)).insertText("uvezeno ", at(tr.doc, 2));
        return tr.insert(how === "blocks" ? at(tr.doc, 1) - 1 : tr.doc.content.size, [text("uvezeno prvo"), table!.create(TABLE), text("uvezeno drugo")]);
      }, { source: "paste", studioImport: IMPORT });
      ana.type("tipkano ", 1);
      ivo.type("Ivo: ", 1);
      await ivo.settle();
      await ana.settle();
      await ivo.settle();
      expect(server.events.filter(({ source }) => source === "import"), `${version} ${how}`).toHaveLength(1);
      expect(server.events.map(texts).join("|")).toContain("tipkano ");
      expect(ana.unsent.takeReturned()).toEqual([]);
      await agree(server, ana, ivo);
    }
  });

  it("6: an import whose steps cannot be described is returned, and does not stop what is typed after it", async () => {
    const { server, ana, ivo } = pair();
    /** A step of some plugin that only this editor knows. */
    class Unknown extends Step {
      constructor(readonly inner: Step) { super(); }
      apply(doc: PmNode) { return this.inner.apply(doc); }
      override getMap() { return this.inner.getMap(); }
      invert(doc: PmNode) { return this.inner.invert(doc); }
      map(mapping: Mappable) { const moved = this.inner.map(mapping); return moved && new Unknown(moved); }
      toJSON(): never { throw new Error("no written form"); }
    }
    const unknown = (words: string) => (tr: Transaction) => tr.step(new Unknown(new ReplaceStep(1, 1, new Slice(Fragment.from(tr.doc.type.schema.text(words)), 0, 0))));
    ana.edit(unknown("nepoznato "), { source: "paste", studioImport: IMPORT });
    ana.type("poslije ", at(ana.doc(), 1));
    ana.edit(unknown("bez veze "));
    await ana.settle();
    await ivo.settle();
    expect(ana.unsent.takeReturned().map(({ text }) => text)).toEqual(["nepoznato "]);
    expect(server.events.map(texts)).toEqual(["poslije bez veze "]);
    await agree(server, ana, ivo);
  });

  it("7: the words of a table are returned once: put in and changed, changed twice, and changed beside its title", async () => {
    const { server, ana, ivo } = pair();
    const cells = (words: string) => (tr: Transaction) => { const pos = tr.doc.children.findIndex(({ type }) => type.name === "table"); return tr.setNodeAttribute(at(tr.doc, pos) - 1, "rows", [[words, "b"]]); };
    // Put in and then changed, inside a paragraph's own deletion by Ivo: the whole import is one that lost a part.
    ana.edit((tr) => tr.insertText("prije ", at(tr.doc, 1)).insert(at(tr.doc, 2) - 1, tr.doc.type.schema.nodes.table!.create(TABLE)), { source: "paste", studioImport: IMPORT });
    ana.edit(cells("prva"));
    ana.edit(cells("druga"));
    removeBlock(ivo, 1);
    await ivo.settle();
    await ana.settle();
    expect(ana.unsent.takeReturned().map(({ text }) => text).join("|")).toBe("prije |druga\nb");
    ana.edit((tr) => tr.insert(at(tr.doc, 1) - 1, tr.doc.type.schema.nodes.table!.create(TABLE)));
    await ana.settle();
    await ivo.settle();
    ana.edit(cells("treća"));
    ana.edit((tr) => tr.setNodeAttribute(at(tr.doc, 1) - 1, "title", "Naslov"));
    ana.edit(cells("četvrta"));
    removeBlock(ivo, 1);
    await ivo.settle();
    await ana.settle();
    expect(ana.unsent.takeReturned().map(({ text }) => text).sort()).toEqual(["Naslov", "četvrta\nb"]);
    await ivo.settle();
    await agree(server, ana, ivo);
  });

  it("9: a fault of the worker takes no text off the sheet", async () => {
    const server = new Server();
    const broken = { digest: () => Promise.reject(new Error("the worker stopped")) } as unknown as EvidenceCompute;
    const ana = writer("ana", server, WORK, undefined, broken);
    ana.type("ostaje ", 1);
    await ana.settle();
    expect([server.events.map(texts), ana.unsent.takeReturned()]).toEqual([["ostaje "], []]);
    await agree(server, ana);
  });

  it("14: a change of this writer without an origin is thrown, never taken for a bad batch", async () => {
    const { server, ana } = pair();
    const stranger = new UnsentChanges(ana.editor, 5, 0, { predecessorSegmentHash: null, sequenceFrom: 1 }, { documentId: "rad", sessionId: "s", evidenceProfileId: "p" }, () => "x");
    ana.type("a", 1);
    await expect(stranger.next()).rejects.toThrow("no origin");
    expect(server.stored).toHaveLength(0);
  });
});

/** The plugin without its answer to a change, as if a repair were missing. */
function withoutRepair(plugin: Plugin): Plugin {
  const { appendTransaction: _none, ...spec } = plugin.spec;
  return Object.assign(new Plugin(spec), { key: (plugin as unknown as { key: string }).key });
}

describe("another tab goes on", () => {
  /** A new tab on what the closed one kept; `change` spoils it on the way. */
  const reopen = (person: Writer, name: string, server: Server, change: (kept: KeptChanges) => KeptChanges = (kept) => kept) => {
    const { revision, head, document } = person.unsent.base;
    const kept = change(structuredClone(person.unsent.kept()));
    const next = writer(name, server, document.toJSON() as object, undefined, undefined, person.version, { revision, head });
    person.editor.destroy();
    next.unsent.restore(kept);
    return next;
  };
  const NONE = (change: StoredChange): StoredChange => ({ ...change, steps: [{ kind: "step", json: { stepType: "replace", from: 9_000, to: 9_001 } }] });

  it("4: what goes after it is byte for byte what would have gone without it: source, minute, limits and links", async () => {
    for (const version of [4, 5] as const) {
      const ana = writer("ana", new Server(), WORK, undefined, undefined, version);
      ana.type("Uvod. ", 1);
      ana.edit((tr) => tr.split(5));
      ana.edit((tr) => tr.insertText("iz Worda ", 5), { source: "paste", paste: { kind: "external", external: "word" } });
      ana.edit((tr) => asAiTransfer(tr.insertText("prijedlog ", 5), null), { aiTransfer: TRANSFER });
      ana.clock.now += 90_000;
      const { paragraph: p, table } = ana.editor.schema.nodes;
      ana.edit((tr) => tr.insert(0, [p!.create(null, ana.editor.schema.text("uvezeno")), table!.create(TABLE)]), { source: "paste", studioImport: IMPORT });
      ana.unsent.seal();
      ana.type("kraj ", at(ana.doc(), 3));
      // The end of a part with nothing in the next one yet comes along too.
      ana.unsent.seal();
      const [open, closed] = [new Server(), new Server()];
      const next = writer("ana", closed, ana.unsent.base.document.toJSON() as object, undefined, undefined, version);
      next.unsent.restore(structuredClone(ana.unsent.kept()));
      const sent = [];
      for (const [person, server] of [[ana, open], [next, closed]] as const) {
        person.clock.now = NOON + 60_000;
        person.type("poslije ", at(person.doc(), 3));
        const out: Shipment[] = [];
        for (let shipment = await person.unsent.next(); shipment; shipment = await person.unsent.next()) {
          out.push(shipment);
          person.unsent.answered(shipment.clientTransactionId, server.commit(shipment));
        }
        await agree(server, person);
        sent.push(out);
      }
      expect(sent[1]).toEqual(sent[0]);
      expect(sent[0]!.length).toBe(4);
    }
  });

  it("2, 3: a shipment that was stored before the tab closed is sent as the same bytes, or known among what came", async () => {
    for (const met of [false, true]) {
      const { server, ana, ivo } = pair();
      ana.type("prvo ", 1);
      const sent = (await ana.unsent.next())!;
      server.commit(sent);
      ana.type("drugo ", at(ana.doc(), 1));
      const next = reopen(ana, "ana-2", server);
      expect(await next.unsent.next()).toEqual(sent);
      if (met) { ivo.type("Ivo: ", at(ivo.doc(), 2)); await ivo.settle(); }
      await next.settle();
      await ivo.settle();
      expect(server.events.map(texts).sort()).toEqual(met ? ["Ivo: ", "drugo ", "prvo "] : ["drugo ", "prvo "]);
      expect(next.unsent.takeReturned()).toEqual([]);
      await agree(server, next, ivo);
    }
  });

  it("5: a step without a written form of the format is kept: the repair of text, and one nobody else knows as what it did", async () => {
    const { server, ana, ivo } = pair();
    const mark = ana.editor.schema.marks.bold!.create();
    ana.edit((tr) => tr.step(new RepairRuns([{ from: 1, to: 4, text: "PRV", marks: [mark] }, { from: 6, to: 7, text: "", marks: [] }])));
    class Unknown extends Step {
      constructor(readonly inner: Step) { super(); }
      apply(doc: PmNode) { return this.inner.apply(doc); }
      override getMap() { return this.inner.getMap(); }
      invert(doc: PmNode) { return this.inner.invert(doc); }
      map(mapping: Mappable) { const moved = this.inner.map(mapping); return moved && new Unknown(moved); }
      toJSON(): never { throw new Error("no written form"); }
    }
    ana.edit((tr) => tr.step(new Unknown(new ReplaceStep(at(tr.doc, 1), at(tr.doc, 1, 5), new Slice(Fragment.from(tr.doc.type.schema.text("Peti")), 0, 0)))));
    const before = ana.doc().toJSON() as unknown;
    const next = reopen(ana, "ana-2", server);
    expect(next.doc().toJSON()).toEqual(before);
    ivo.type("Ivo ", at(ivo.doc(), 2));
    await ivo.settle();
    await next.settle();
    await ivo.settle();
    expect(next.unsent.takeReturned()).toEqual([]);
    await agree(server, next, ivo);
  });

  it("15: a change that cannot be read or does not fit gives its words back, with all after it; what came before goes on", async () => {
    const { server, ana, ivo } = pair();
    ana.type("dobro ", 1);
    for (const letter of "tekst") ana.type(letter, at(ana.doc(), 1, ana.doc().child(1).textContent.indexOf("Drugi")));
    ana.edit((tr) => tr.insert(0, tr.doc.type.schema.nodes.table!.create(TABLE)), { source: "paste" });
    const next = reopen(ana, "ana-2", server, (kept) => ({ ...kept, changes: kept.changes.map((change, i) => (i === 1 ? { ...change, steps: [...change.steps, ...NONE(change).steps] } : change)) }));
    expect(next.unsent.takeReturned().map(({ text, pos }) => [text, pos])).toEqual([["tekst", null], ["a\nb", null]]);
    await next.settle();
    await ivo.settle();
    expect(server.events.map(texts)).toEqual(["dobro "]);
    await agree(server, next, ivo);
  });

  it("15: a damaged change inside a shipment on its way: all words are returned, nothing is sent twice", async () => {
    const { server, ana, ivo } = pair();
    ana.type("prvo ", 1);
    ana.edit((tr) => tr.insertText("drugo ", at(tr.doc, 1)), { source: "paste" });
    server.commit((await ana.unsent.next())!);
    const next = reopen(ana, "ana-2", server, (kept) => ({ ...kept, changes: kept.changes.map((change, i) => (i === 1 ? { ...change, steps: [...change.steps, ...NONE(change).steps] } : change)) }));
    expect(next.unsent.takeReturned().map(({ text }) => text)).toEqual(["prvo ", "drugo "]);
    await next.settle();
    await ivo.settle();
    expect(server.events.map(texts).join("")).toBe("prvo drugo ");
    await agree(server, next, ivo);
  });

  it("16: a shipment refused for good is given up: its text is returned, what was typed after it and what others wrote go on", async () => {
    for (const closed of [false, true]) {
      const { server, ana, ivo } = pair();
      ana.type("odbijeno ", 1);
      const { clientTransactionId } = (await ana.unsent.next())!;
      ana.unsent.answered(clientTransactionId, { status: "forbidden" });
      ana.type("kasnije ", at(ana.doc(), 1));
      ivo.type("Ivo: ", at(ivo.doc(), 2));
      await ivo.settle();
      const next = closed ? reopen(ana, "ana-2", server) : ana;
      expect(next.unsent.refused).toBe("forbidden");
      expect(await next.unsent.next()).toBeNull();
      expect(next.unsent.release()).toBe(true);
      expect(next.unsent.refused).toBeNull();
      expect(next.unsent.takeReturned().map(({ text }) => text)).toEqual(["odbijeno "]);
      await next.settle();
      await ivo.settle();
      expect(server.events.map(texts)).toEqual(["Ivo: ", "kasnije "]);
      await agree(server, next, ivo);
    }
  });

  it("17: a base refused while nothing newer is there is named, and goes on as soon as something is", async () => {
    const { server, ana, ivo } = pair();
    ana.type("prvo ", 1);
    ana.unsent.answered((await ana.unsent.next())!.clientTransactionId, { status: "chain_conflict" });
    expect(ana.unsent.refused).toBeNull();
    expect(await ana.pull()).toBe("received");
    expect(ana.unsent.refused).toBe("chain_refused");
    expect(ana.text()).toContain("prvo ");
    ivo.type("Ivo: ", at(ivo.doc(), 2));
    await ivo.settle();
    await ana.settle();
    await ivo.settle();
    expect(ana.unsent.refused).toBeNull();
    expect(server.events.map(texts)).toEqual(["Ivo: ", "prvo "]);
    await agree(server, ana, ivo);
  });

  it("18: returned text nobody took yet comes along", async () => {
    const { server, ana, ivo } = pair();
    ana.type("izgubljeno ", at(ana.doc(), 1));
    removeBlock(ivo, 1);
    await ivo.settle();
    await ana.settle();
    const next = reopen(ana, "ana-2", server);
    expect(next.unsent.takeReturned().map(({ text }) => text)).toEqual(["izgubljeno "]);
    expect(next.unsent.kept().returned).toEqual([]);
  });

  it("20: 1000 waiting changes on a work of 120 pages are kept one by one, and read back", async () => {
    const server = new Server();
    const words = "Probna rečenica o vrtu i vodi za ovaj pokus. ".repeat(13).trim();
    const long = { type: "doc", content: Array.from({ length: 360 }, (_, i) => ({ type: "paragraph", attrs: { nodeId: `aaaaaaaa-0000-4000-8000-${String(i).padStart(12, "0")}` }, content: [{ type: "text", text: words }] })) };
    const ana = writer("ana", server, long);
    const rows: StoredChange[] = [];
    let worst = 0;
    for (let i = 0; i < 1_000; i++) {
      ana.type("a", at(ana.doc(), 100, i));
      const from = performance.now();
      rows.push(...ana.unsent.kept(rows.length).changes);
      worst = Math.max(worst, performance.now() - from);
    }
    const all = performance.now();
    const kept = ana.unsent.kept();
    const read = performance.now();
    expect(rows).toEqual(kept.changes);
    const next = writer("ana-2", server, long);
    const put = performance.now();
    next.unsent.restore(structuredClone(kept));
    console.info(`1000 waiting changes, 120 pages: one more kept ${worst.toFixed(1)} ms, all kept ${(read - all).toFixed(1)} ms, put back ${(performance.now() - put).toFixed(1)} ms`);
    expect(next.text()).toBe(ana.text());
    // Wide, so a busy CI does not fail it and a walk over all changes for each change does.
    expect(performance.now() - put).toBeLessThan(2_000);
  }, 60_000);
});

describe("the server's own rules", () => {
  /** What the server does before it stores a segment. One it refuses would stop this writer's sending for good. */
  const accepts = async (server: Server, version: 4 | 5) => {
    const base = (version === 5 ? tiptapToCanonicalV5 : tiptapToCanonicalV4)(writer("osnova", new Server(), WORK, undefined, undefined, version).doc().toJSON());
    if (!base.ok) throw new Error("no valid work");
    expect(await replayEvidenceSegmentsV2(base.doc as unknown as JcsJsonValue, server.segments, createBrowserAcademicReplayer(version))).toMatchObject({ ok: true });
  };

  for (const version of [4, 5] as const) for (const type of ["heading", "bulletItem"] as const) for (const sent of [false, true]) {
    it(`v${version}: a ${type} made of a paragraph another writer deletes${sent ? ", sent before," : ""} is undone, and what follows goes too`, async () => {
      const server = new Server();
      const [ana, ivo] = [writer("ana", server, WORK, undefined, undefined, version), writer("ivo", server, WORK, undefined, undefined, version)];
      ivo.edit((tr) => { const pos = at(tr.doc, 2); return tr.setBlockType(pos, pos, tr.doc.type.schema.nodes[type]!, type === "heading" ? { level: 1 } : {}); });
      if (sent) { await ivo.settle(); await ana.settle(); }
      removeBlock(ana, 2);
      await ana.settle();
      await ivo.pull();
      undo(ivo.editor.state, ivo.editor.view.dispatch);
      ivo.type("dalje ", 1);
      await ivo.settle();
      await ana.settle();
      expect(ivo.unsent.refused).toBeNull();
      expect(server.events.map(texts).join("")).toContain("dalje ");
      await agree(server, ana, ivo);
      await accepts(server, version);
    });
  }

  it("one change the rules refuse goes as one replacement, and the typing round it goes as it was made", async () => {
    const { server, ana, ivo } = pair();
    for (const letter of "prije") { ana.type(letter, at(ana.doc(), 0)); ana.clock.now += 200; }
    ivo.edit((tr) => { const pos = at(tr.doc, 2); return tr.setBlockType(pos, pos, tr.doc.type.schema.nodes.heading!, { level: 1 }); });
    for (const letter of "tekst") { ivo.type(letter, at(ivo.doc(), 1)); ivo.clock.now += 200; }
    removeBlock(ana, 2);
    await ana.settle();
    await ivo.pull();
    undo(ivo.editor.state, ivo.editor.view.dispatch);
    await ivo.settle();
    await ana.settle();
    expect(ivo.unsent.takeReturned()).toEqual([]);
    await agree(server, ana, ivo);
    await accepts(server, 5);
  });

  // From the middle of one letter to the middle of the next: what is left is whole, so nothing repairs it (QA of #3072).
  it.each([4, 5] as const)("v%i: a deletion that cuts two letters in half does not stop what follows", async (version) => {
    const server = new Server();
    const ana = writer("ana", server, WORK, undefined, undefined, version);
    const pos = at(ana.doc(), 1);
    ana.type("a😀😁b", pos);
    await ana.settle();
    ana.edit((tr) => tr.delete(pos + 2, pos + 4));
    ana.type("dalje ", at(ana.doc(), 0));
    await ana.settle();
    expect([ana.unsent.refused, ana.unsent.takeReturned(), ana.text()]).toEqual([null, [], "dalje Prvi odlomak.|a😁bDrugi odlomak.|Treći odlomak."]);
    expect(server.events.map(texts).join("")).toContain("dalje ");
    await agree(server, ana);
    await accepts(server, version);
  });

  it("typing is sent without the replay, and any other change after it", async () => {
    let replays = 0;
    const inThread = computeInThread(replayerFor(5));
    const ana = writer("ana", new Server(), WORK, undefined, { ...inThread, replay: (document, segment) => { replays += 1; return inThread.replay(document, segment); } });
    ana.type("upis", 1);
    ana.edit((tr) => tr.delete(2, 4));
    expect(await ana.unsent.next()).not.toBeNull();
    expect(replays).toBe(0);
    const ivo = writer("ivo", new Server(), WORK, undefined, { ...inThread, replay: (document, segment) => { replays += 1; return inThread.replay(document, segment); } });
    ivo.edit((tr) => tr.split(5));
    expect(await ivo.unsent.next()).not.toBeNull();
    expect(replays).toBe(1);
  });
});

describe("time and order", () => {
  it("11: the clock goes back, then three stale bases: every minute stays as it was when the change was made", async () => {
    const { server, ana, ivo } = pair();
    ana.type("prvo ", 1);
    ana.clock.now -= 600_000;
    ana.unsent.seal();
    ana.type("drugo ", at(ana.doc(), 1));
    ana.clock.now += 720_000;
    ana.type("treće ", at(ana.doc(), 2));
    for (let i = 0; i < 3; i++) {
      const shipment = (await ana.unsent.next())!;
      ivo.clock.now += 3_600_000;
      ivo.type(`${i}`, at(ivo.doc(), 0));
      await ivo.settle();
      ana.unsent.answered(shipment.clientTransactionId, server.commit(shipment));
      expect(await ana.pull()).toBe("received");
    }
    await ana.settle();
    expect(server.segments.filter(({ sessionId }) => sessionId === "sesija-ana").map(({ observedStartedAt }) => observedStartedAt))
      .toEqual(["2026-11-20T12:00:00.000Z", "2026-11-20T12:00:00.000Z", "2026-11-20T12:02:00.000Z"]);
  });

  it("13: undo and redo over a waiting, a moved and a frozen change stay a readable record", async () => {
    const { server, ana, ivo } = pair();
    const press = (command: typeof undo) => command(ana.editor.state, (tr) => ana.editor.view.dispatch(tr));
    ana.type("prvo ", 1);
    press(undo);
    press(redo);
    const frozen = (await ana.unsent.next())!;
    press(undo);
    ivo.type("Ivo ", at(ivo.doc(), 0));
    await ivo.settle();
    ana.unsent.answered(frozen.clientTransactionId, server.commit(frozen));
    expect(await ana.pull()).toBe("received");
    press(redo);
    await ana.settle();
    await ivo.settle();
    expect(ana.text()).toContain("prvo ");
    await agree(server, ana, ivo);
  });

  it("17: with a stale base every time the changes neither grow, nor go, nor turn", async () => {
    const { server, ana, ivo } = pair();
    ana.type("prvo ", 1);
    ana.type("drugo ", at(ana.doc(), 1));
    const keys = new Set<string>();
    for (let i = 0; i < 20; i++) {
      const shipment = (await ana.unsent.next())!;
      keys.add(shipment.clientTransactionId);
      expect(shipment.steps).toBe(2);
      ivo.type("x", at(ivo.doc(), 2));
      await ivo.settle();
      ana.unsent.answered(shipment.clientTransactionId, server.commit(shipment));
      expect(await ana.pull()).toBe("received");
    }
    expect(keys.size).toBe(20);
    await ana.settle();
    expect(server.events.slice(20).map(texts)).toEqual(["prvo drugo "]);
    await agree(server, ana);
  });

  it("16: 1000 changes waiting on a work of 120 pages: no single task holds the sheet for long", async () => {
    const server = new Server();
    const words = "Probna rečenica o vrtu i vodi za ovaj pokus. ".repeat(13).trim();
    const long = { type: "doc", content: Array.from({ length: 360 }, (_, i) => ({ type: "paragraph", attrs: { nodeId: `aaaaaaaa-0000-4000-8000-${String(i).padStart(12, "0")}` }, content: [{ type: "text", text: words }] })) };
    const [ana, ivo] = [writer("ana", server, long, budgetedPause()), writer("ivo", server, long)];
    for (let i = 0; i < 1_000; i++) { ana.type("a", at(ana.doc(), 100, i)); ana.clock.now += 150; }
    ivo.type("Ivo ", at(ivo.doc(), 20));
    await ivo.settle();
    /** The longest time the page could neither paint nor take a key while `work` ran. */
    const longestTask = async (work: () => Promise<unknown>) => {
      let [longest, last, on] = [0, performance.now(), true];
      const beat = () => {
        const now = performance.now();
        longest = Math.max(longest, now - last);
        last = now;
        if (on) setImmediate(beat);
      };
      setImmediate(beat);
      await work();
      await new Promise((resolve) => setImmediate(resolve));
      on = false;
      return Math.round(longest);
    };
    const move = await longestTask(ana.pull);
    const make = await longestTask(() => ana.unsent.next());
    const shipment = (await ana.unsent.next())!;
    const confirm = await longestTask(async () => ana.unsent.answered(shipment.clientTransactionId, server.commit(shipment)));
    console.info(`1000 waiting changes, 120 pages, longest task: ${JSON.stringify({ move, make, confirm })} ms`);
    // The plan's limit is 50 ms on a quiet machine; this one is wide so a busy CI does not fail it and a walk over all changes for each change does.
    expect(Math.max(move, make, confirm)).toBeLessThan(500);
    await ana.settle();
    await agree(server, ana);
  }, 60_000);

  it("letters typed in a row move as the library moves them one by one, whatever another writer did around them", () => {
    let seed = 7;
    const pick = (below: number) => (seed = (seed * 48271) % 2147483647) % below;
    const place = (doc: PmNode) => { const index = pick(3); return { from: at(doc, index, pick(doc.child(index).content.size + 1)), end: at(doc, index, doc.child(index).content.size) }; };
    type Kept = { step: Step; inverted: Step };
    let inRow = 0;
    for (let round = 0; round < 300; round++) {
      const { ana, ivo } = pair();
      let caret = place(ana.doc()).from;
      for (let i = 0; i < 12; i++) {
        const letters = "abc".slice(0, 1 + pick(3));
        if (pick(4) === 0) caret = place(ana.doc()).from;
        else inRow += 1;
        if (pick(6) === 0) {
          const { from, end } = place(ana.doc());
          ana.edit((tr) => tr.delete(from, Math.min(end, from + 3)));
          caret = from;
        }
        ana.type(letters, caret);
        caret += letters.length;
      }
      for (let i = 0; i < 4; i++) {
        const { from, end } = place(ivo.doc());
        ivo.edit((tr) => (pick(2) === 0 ? tr.insertText("Ivo", from) : tr.delete(from, Math.min(end, from + 1 + pick(6)))));
      }
      const { state } = ana.editor;
      const own = state.plugins.map((plugin) => plugin.getState(state) as { unconfirmed?: Kept[] } | undefined).find((held) => held?.unconfirmed)!.unconfirmed!;
      // Every sheet has a schema of its own.
      const others = (sendableSteps(ivo.editor.state)?.steps ?? []).map((step) => Step.fromJSON(state.schema, step.toJSON()));
      // `rebaseSteps` of `prosemirror-collab`, which exports it no more.
      const { tr } = state;
      for (const { inverted } of [...own].reverse()) tr.step(inverted);
      for (const step of others) tr.step(step);
      const library: Step[] = [];
      own.forEach(({ step }, i) => {
        const from = own.length - i;
        const mapped = step.map(tr.mapping.slice(from));
        if (!mapped || tr.maybeStep(mapped).failed) return;
        (tr.mapping as unknown as { setMirror(a: number, b: number): void }).setMirror(from - 1, tr.steps.length - 1);
        library.push(mapped);
      });
      expect(receiveForeignSteps(ana.editor, others)).toBe("received");
      expect(ana.doc().eq(tr.doc)).toBe(true);
      expect((sendableSteps(ana.editor.state)?.steps ?? []).map((step) => step.toJSON())).toEqual(library.map((step) => step.toJSON()));
    }
    expect(inRow).toBeGreaterThan(1_000);
  });

  it("nothing of others enters while a segment is being made", async () => {
    const { server, ana, ivo } = pair();
    ivo.type("Ivo ", 1);
    await ivo.settle();
    ana.type("Ana ", at(ana.doc(), 1));
    const making = ana.unsent.next();
    expect(await Promise.all([ana.unsent.next(), ana.unsent.receive([])])).toEqual([null, "waiting"]);
    ana.unsent.answered((await making)!.clientTransactionId, { status: "stale_base" });
    await ana.settle();
    await agree(server, ana);
  });

  it("taking a change back says which of the others stand, and brings nothing of another writer", async () => {
    const { ana, ivo } = pair();
    const parts: unknown[] = [];
    ana.editor.on("transaction", ({ transaction }: { transaction: Transaction }) => { if (isForeign(transaction)) parts.push(foreignPart(transaction)); });
    ana.edit((tr) => tr.insertText("dva", at(tr.doc, 1, 5)).insertText("tri", at(tr.doc, 2, 5)), { source: "paste", studioImport: IMPORT });
    ana.type("ostaje ", at(ana.doc(), 0));
    removeBlock(ivo, 1);
    await ivo.settle();
    await ana.settle();
    expect(parts.at(-1)).toEqual({ from: 2, to: 2, own: [1] });
  });
});
