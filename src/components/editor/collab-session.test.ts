/**
 * IP-5b: the session of a work several people write, over a real journal, the drain runner, its transport and signed
 * receipts, on one server for all. Every id, key and text is invented. The attacks are those of plan IP-5 (Ductus#2083,
 * c.8052663762).
 */
import { Editor } from "@tiptap/core";
import { afterEach, describe, expect, it, vi } from "vitest";

import { evidenceVerifierFor, createEvidenceTransport } from "../../../packages/editor-core/src/sync/runner/evidence-transport";
import { createDrainRunner } from "../../../packages/editor-core/src/sync/runner/drain-runner";
import { DOC, DOMAIN, UTC, conflict, journalKit, json, raw, sha256, trusted, type Body } from "../../../packages/editor-core/src/sync/runner/evidence-test-kit";
import { WorkServer } from "../../../packages/editor-core/src/journal/unsent-test-kit";
import type { QueuedTransaction } from "../../../packages/editor-core/src/sync/journal-types";
import { REVISION_ZERO_V4_SHA256, REVISION_ZERO_V5_SHA256 } from "../../../packages/editor-core/src/document/document/revision-zero";
import { computeInThread, replayerFor } from "../../../packages/editor-core/src/editor/evidence-compute";
import { V4_CORE_EXTENSIONS } from "../../../packages/editor-core/src/editor/extensions-v4";
import { simultaneousPlugins } from "../../../packages/editor-core/src/editor/foreign-steps";
import { canonicalToTiptapV4 } from "../../../packages/editor-core/src/editor/interop-v4";
import { createEditorExtensionsV4, createEditorExtensionsV5 } from "../../../packages/editor-core/src/editor/schema";
import { createCommitProtocol, decodeBase64, type OpenOutcome } from "@/client/evidence-ingest";
import type { AtomicDexieJournal } from "@/lib/journal/atomic-dexie-journal";
import { APART, CollabSession, type CollabSessionDeps } from "./collab-session";

const kit = journalKit("7");
type Reply = (body: Body, accept: () => Response) => Response | Error;
type Pages = Awaited<ReturnType<typeof open>>;
const pages: Pages[] = [];
afterEach(async () => {
  for (const page of pages.splice(0)) page.crash();
  await kit.cleanup();
});

/** One work on one server; `replies` stand in for its next answers to the commit route. */
function world(version: 4 | 5 = 5) {
  const work = new WorkServer(version);
  const calls: Body[] = [];
  const replies: Reply[] = [];
  const state = { submitted: false };
  const fetchImpl = async (_url: string, init: RequestInit) => {
    const body = JSON.parse(init.body as string) as Body;
    calls.push(body);
    const segment = decodeBase64(body.segments[0])!;
    const segmentHash = sha256(segment);
    const accept = () => {
      const known = work.stored.some(({ hash }) => hash === segmentHash);
      const answer = work.commit({ clientTransactionId: body.clientTransactionId, baseRevision: body.baseRevision, segment, segmentHash });
      if (!("revision" in answer)) return conflict("stale_base", work.stored.length);
      const signedReceipt = trusted.sign({ documentId: DOC, clientTransactionId: body.clientTransactionId, revision: answer.revision, segmentHash });
      return json(200, { status: known ? "duplicate" : "committed", revision: answer.revision, receipt: { status: "signed", signedReceipt } });
    };
    const reply = replies.shift();
    const answer = reply ? reply(body, accept) : accept();
    if (answer instanceof Error) throw answer;
    return answer;
  };
  const answer = async (): Promise<OpenOutcome> => {
    const { opened } = await work.opening();
    return { status: "opened", work: {
      ...opened, evidenceDomainId: DOMAIN, receiptKeys: [trusted.key], submitted: state.submitted, schemaVersion: version,
      revisionZeroHash: version === 5 ? REVISION_ZERO_V5_SHA256 : REVISION_ZERO_V4_SHA256,
    } };
  };
  return { version, work, calls, replies, state, fetchImpl, answer };
}
type World = ReturnType<typeof world>;

/** A page of one writer. `scope` is that writer's journal on that device; the clock and the timers are the test's. */
async function open(at: World, scope: string, over: Partial<CollabSessionDeps> = {}, device = { online: true, now: Date.parse(UTC) }) {
  const journal: AtomicDexieJournal = kit.open(scope);
  const timers: (() => void)[] = [];
  const online: (() => void)[] = [];
  const closers: (() => void)[] = [];
  const seen: string[] = [];
  const session = new CollabSession({
    journal, documentId: DOC, schemaVersion: at.version, open: async () => (device.online ? at.answer() : { status: "unavailable" }),
    segmentsAfter: async (revision) => ({ status: "read", segments: at.work.stored.filter((row) => row.revision > revision) }),
    createRunner: (work, verified, drain) => createDrainRunner<QueuedTransaction>({
      journal: drain, transport: createEvidenceTransport(at.fetchImpl, createCommitProtocol(), verified), verifyFor: evidenceVerifierFor(work), now: () => device.now, jitter: () => 0.5,
    }),
    network: { online: () => device.online, onOnline: (listener) => { online.push(listener); return () => {}; } },
    watchSubmission: (listener) => { closers.push(listener); return () => {}; },
    compute: computeInThread(replayerFor(at.version)), now: () => new Date(device.now),
    setTimer: (run) => timers.push(run), clearTimer: () => { timers.length = 0; }, ...over,
  });
  session.subscribe(({ state }) => { if (seen.at(-1) !== state) seen.push(state); });
  const loaded = await session.load();
  if (loaded.kind !== "ready") return { journal, session, loaded, seen, device, crash: () => { session.close(); journal.close(); } } as never as Page;
  const editor = new Editor({
    element: null, enableCoreExtensions: V4_CORE_EXTENSIONS, content: canonicalToTiptapV4(loaded.document as never) as object,
    extensions: at.version === 5 ? createEditorExtensionsV5() : createEditorExtensionsV4(),
  });
  editor.view.updateState(editor.state.reconfigure({ plugins: simultaneousPlugins(editor.extensionManager.plugins, scope) }));
  editor.on("transaction", ({ transaction, appendedTransactions }) => { session.record([transaction, ...appendedTransactions]); });
  await session.attach(editor);
  const idle = async () => {
    do {
      await session.settled();
      await new Promise((resolve) => setTimeout(resolve, 0));
    } while (session.snapshot().state === "SAVING_LOCAL");
  };
  const page = {
    journal, session, editor, seen, device, loaded, idle, timers,
    type: (text: string, pos = 1) => { editor.view.dispatch(editor.state.tr.insertText(text, pos)); },
    text: () => editor.state.doc.textBetween(0, editor.state.doc.content.size, "|"),
    /** The author paused, and everything that follows from it is done. */
    rest: async () => { await session.propose(); await idle(); },
    pull: async () => { session.pull(); await idle(); },
    /** The network is back, or the wait is over. */
    again: async () => { device.now += 600_000; for (const run of timers.splice(0)) run(); for (const run of online) run(); await idle(); },
    submit: () => { for (const run of closers) run(); },
    returned: async () => (await journal.readReturned(DOC)).flatMap((copy) => copy.returned.map(({ text }) => text)),
    crash: () => { session.close(); editor.destroy(); journal.close(); },
  };
  await idle();
  return page;
}
type Page = { [K in keyof Opened]: Opened[K] };
type Opened = {
  journal: AtomicDexieJournal; session: CollabSession; editor: Editor; seen: string[]; device: { online: boolean; now: number }; loaded: Awaited<ReturnType<CollabSession["load"]>>;
  idle: () => Promise<void>; timers: (() => void)[]; type: (text: string, pos?: number) => void; text: () => string; rest: () => Promise<void>; pull: () => Promise<void>;
  again: () => Promise<void>; submit: () => void; returned: () => Promise<string[]>; crash: () => void;
};
const visit = async (at: World, scope = kit.nextScope(), over: Partial<CollabSessionDeps> = {}, device?: { online: boolean; now: number }) => {
  const page: Page = await open(at, scope, over, device);
  pages.push(page as Pages);
  return page;
};
/** The tab is gone at once. */
const leaveAt = (page: Page) => pages.splice(pages.indexOf(page as Pages), 1)[0]!.crash();
const LOST: Reply = () => new TypeError("network");

describe.each([4, 5] as const)("v%i", (version) => {
  it("says on the device only once the change is kept, and saved only once its receipt is verified", async () => {
    const at = world(version);
    const page = await visit(at);
    expect(page.session.snapshot()).toMatchObject({ state: "LOCAL_DURABLE", receiptVerified: false, unconfirmed: false });
    page.type("Prvi redak");
    expect(page.session.snapshot()).toMatchObject({ unconfirmed: true });
    await page.rest();
    expect(page.seen.filter((state) => state !== "SAVING_LOCAL")).toEqual(["LOCAL_DURABLE", "EDITING", "LOCAL_DURABLE", "SYNCING", "SYNCED"]);
    expect(page.session.snapshot()).toMatchObject({ state: "SYNCED", receiptVerified: true, unconfirmed: false, failure: null });
    expect(await at.work.times("Prvi redak")).toBe(1);
    expect(await page.session.heldRows()).toBe(0);
  });

  it("two writers at once: each gets the other's words, nobody's are lost or doubled", async () => {
    const at = world(version);
    const [ana, ivo] = [await visit(at), await visit(at)];
    ana.type("Zajednički tekst");
    await ana.rest();
    await ivo.pull();
    ana.type("Ana ", 1);
    ivo.type(" Ivo", ivo.editor.state.doc.content.size - 1);
    await ana.rest();
    await ivo.rest();
    await ana.pull();
    expect(ana.text()).toBe("Ana Zajednički tekst Ivo");
    expect(ivo.text()).toBe(ana.text());
    expect([ana, ivo].map((page) => page.session.snapshot().state)).toEqual(["SYNCED", "SYNCED"]);
    expect(await at.work.times("Ana Zajednički tekst Ivo")).toBe(1);
  });

  it("2, 3: the answer was lost and the tab closed: the same bytes under the same key, also after the others went on", async () => {
    const at = world(version);
    const scope = kit.nextScope();
    const first = await visit(at, scope);
    at.replies.push((_body, accept) => { accept(); return new TypeError("network"); });
    first.type("Izgubljen odgovor");
    await first.rest();
    expect(first.session.snapshot()).toMatchObject({ state: "ERROR", awaitingReply: true });
    leaveAt(first);
    const ivo = await visit(at);
    ivo.type("Ivo ");
    await ivo.rest();
    const second = await visit(at, scope);
    await second.idle();
    expect(at.calls.filter(({ clientTransactionId }) => clientTransactionId === at.calls[0]!.clientTransactionId).map(({ segments }) => segments[0])).toEqual([at.calls[0]!.segments[0], at.calls[0]!.segments[0]]);
    expect(second.text()).toBe("Ivo Izgubljen odgovor");
    expect(await at.work.times("Izgubljen odgovor")).toBe(1);
    expect(second.session.snapshot()).toMatchObject({ state: "SYNCED", unconfirmed: false });
  });

  it("offline: kept, opened again without the server, and sent when the network is back", async () => {
    const at = world(version);
    const scope = kit.nextScope();
    const first = await visit(at, scope);
    first.device.online = false;
    first.type("Bez mreže");
    await first.rest();
    expect(first.session.snapshot()).toMatchObject({ state: "LOCAL_DURABLE", unconfirmed: true });
    leaveAt(first);
    const second = await visit(at, scope, {}, { online: false, now: Date.parse(UTC) });
    expect(second.text()).toBe("Bez mreže");
    expect(at.calls).toHaveLength(0);
    second.device.online = true;
    await second.again();
    expect(second.session.snapshot().state).toBe("SYNCED");
    expect(await at.work.times("Bez mreže")).toBe(1);
  });
});

describe("what an answer means", () => {
  it("2: a shipment that could not be kept never leaves", async () => {
    const at = world();
    let full = false;
    const scope = kit.nextScope();
    const page = await visit(at, scope);
    const write = page.journal.writeUnsent.bind(page.journal);
    vi.spyOn(page.journal, "writeUnsent").mockImplementation(async (id, rows, when) => {
      if (full) throw Object.assign(new Error("full"), { name: "QuotaExceededError" });
      return write(id, rows, when);
    });
    full = true;
    page.type("Pun disk");
    await page.rest();
    expect(page.session.snapshot()).toMatchObject({ state: "ERROR", failure: "quota", unconfirmed: true });
    expect(at.calls).toHaveLength(0);
    full = false;
    page.type("još ");
    await page.rest();
    expect(page.session.snapshot()).toMatchObject({ state: "SYNCED", failure: null });
    expect(await at.work.times("još Pun disk")).toBe(1);
  });

  it("a receipt signed for another segment confirms nothing, and the shipment is asked about again", async () => {
    const at = world();
    const page = await visit(at);
    at.replies.push((body) => json(200, { status: "committed", revision: 1, receipt: { status: "signed", signedReceipt: trusted.sign({ documentId: DOC, clientTransactionId: body.clientTransactionId, revision: 1, segmentHash: "f".repeat(64) }) } }));
    page.type("Lažna potvrda");
    await page.rest();
    expect(page.session.snapshot()).toMatchObject({ state: "ERROR", receiptVerified: false, unconfirmed: true });
    expect(await page.session.heldRows()).toBe(1);
  });

  it("16: refused for good: named, nothing more goes out; given up, its text is returned and the others' changes come", async () => {
    const at = world();
    const page = await visit(at);
    at.replies.push(() => json(413, { status: "too_large" }));
    page.type("Odbijeno");
    await page.rest();
    expect(page.session.snapshot()).toMatchObject({ state: "ERROR", refused: true, refusal: "too_large" });
    const sent = at.calls.length;
    await page.again();
    expect(at.calls).toHaveLength(sent);
    const ivo = await visit(at);
    ivo.type("Ivo piše");
    await ivo.rest();
    expect(await page.session.release()).toBe(true);
    await page.idle();
    expect(page.text()).toBe("Ivo piše");
    expect(await page.returned()).toEqual(["Odbijeno"]);
    expect(page.session.snapshot()).toMatchObject({ refused: false, refusal: null });
    expect(await page.session.heldRows()).toBe(1);
  });

  it("17: refused for its base, and the server holds nothing newer: named, not silent", async () => {
    const at = world();
    const page = await visit(at);
    at.replies.push(() => conflict("chain_conflict", 0));
    page.type("Zastoj");
    await page.rest();
    expect(page.session.snapshot()).toMatchObject({ state: "ERROR", refused: true, refusal: "chain_refused", unconfirmed: true });
    expect(page.text()).toBe("Zastoj");
  });

  it("the server's wait holds the next request, and only as long as it says", async () => {
    const at = world();
    const page = await visit(at);
    at.replies.push(() => new Response("{}", { status: 429, headers: { "retry-after": "60" } }));
    page.type("Previše zahtjeva");
    await page.rest();
    page.type("još ");
    await page.rest();
    expect(at.calls).toHaveLength(1);
    await page.again();
    expect(page.session.snapshot().state).toBe("SYNCED");
    expect(await at.work.times("još Previše zahtjeva")).toBe(1);
  });

  it("a stored segment that does not continue the work is never taken: nothing goes out, nothing is lost", async () => {
    const at = world();
    const page = await visit(at, undefined, { segmentsAfter: async () => ({ status: "read", segments: [{ revision: 1, segment: new TextEncoder().encode("{}") }] }) });
    await page.pull();
    page.type("Ostaje");
    await page.rest();
    expect(page.session.snapshot()).toMatchObject({ refusal: APART, state: "ERROR", unconfirmed: true });
    expect(at.calls).toHaveLength(0);
    expect(page.text()).toBe("Ostaje");
  });
});

describe("what was kept before", () => {
  it.each([
    ["a segment made the old way", async (journal: AtomicDexieJournal) => { await raw(journal).table("pending").put({ documentId: DOC, localSeq: 1, queuedAt: UTC, tx: { kind: "EVIDENCE_SEGMENT", clientTransactionId: "seg" } }); }],
    ["a conflict", async (journal: AtomicDexieJournal) => { await raw(journal).table("meta").update(DOC, { state: "CONFLICT" }); }],
    ["evidence that stopped", async (journal: AtomicDexieJournal) => { await raw(journal).table("meta").update(DOC, { evidenceStopped: "too_large" }); }],
  ] as const)("9: %s keeps today's way out: this session says so, writes nothing and asks nothing more", async (_name, leave) => {
    const at = world();
    const scope = kit.nextScope();
    leaveAt(await visit(at, scope));
    const journal = kit.open(scope);
    await leave(journal);
    const all = async () => Promise.all(raw(journal).tables.map((table) => table.toArray()));
    const before = await all();
    const session = await visit(at, scope);
    expect(session.loaded).toEqual({ kind: "single" });
    expect(await all()).toEqual(before);
    expect(at.calls).toHaveLength(0);
  });

  it("25: the server holds another record at this revision: nothing is sent, every word is offered", async () => {
    const at = world();
    const scope = kit.nextScope();
    const first = await visit(at, scope);
    first.type("Potvrđeno");
    await first.rest();
    first.device.online = false;
    first.type("Neposlano ");
    await first.rest();
    leaveAt(first);
    const other = world();
    const ivo = await visit(other);
    ivo.type("Drugi zapis");
    await ivo.rest();
    const sent = other.calls.length;
    const second = await visit(other, scope);
    expect(other.calls).toHaveLength(sent);
    // The old record still covers what stood here, so its author takes the server's version there.
    expect(second.loaded).toEqual({ kind: "single" });
    const words = (await second.journal.readReturned(DOC)).flatMap((copy) => copy.returned.map(({ text }) => text));
    expect(words).toEqual(["Neposlano "]);
  });

  it("a submitted work opens closed: nothing is written or sent, and what waits stays", async () => {
    const at = world();
    const scope = kit.nextScope();
    const first = await visit(at, scope);
    first.device.online = false;
    first.type("Nakon predaje");
    await first.rest();
    leaveAt(first);
    at.state.submitted = true;
    const second = await visit(at, scope);
    second.type("ne ");
    await second.rest();
    expect(second.session.snapshot()).toMatchObject({ closedBy: "submission", submitted: true, state: "LOCAL_DURABLE" });
    expect(at.calls).toHaveLength(0);
    expect(await raw(second.journal).table("unsentChanges").count()).toBe(1);
  });

  it("the submission closes an open work the same way", async () => {
    const at = world();
    const page = await visit(at);
    at.replies.push(LOST);
    page.type("Predano");
    await page.rest();
    page.submit();
    await page.again();
    expect(page.session.snapshot()).toMatchObject({ closedBy: "submission", failure: null, refused: false });
    expect(at.calls).toHaveLength(1);
  });

  it("the sign-out dialog holds the sending; writing goes on, and it all goes when the dialog closes", async () => {
    const at = world();
    const page = await visit(at);
    page.session.pause();
    page.type("Za vrijeme odjave");
    await page.rest();
    expect(at.calls).toHaveLength(0);
    expect(await page.session.heldRows()).toBe(1);
    page.session.resume();
    await page.idle();
    expect(page.session.snapshot().state).toBe("SYNCED");
    expect(await page.session.heldRows()).toBe(0);
  });
});

/** Mulberry32: the same seed gives the same flow. */
const random = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
};

/**
 * Three writers in any order of writing, pausing, reading, losing the network or an answer, and closing the tab at once.
 * Every word is written once and nobody deletes, so in the end each stands exactly once: in the work, or in the text returned
 * to its author when another broke the paragraph where it was written.
 */
async function flow(seed: number, version: 4 | 5, steps = 40) {
  const next = random(seed);
  const pick = (n: number) => Math.floor(next() * n);
  const at = world(version);
  const scopes = Array.from({ length: 3 }, () => kit.nextScope());
  const writers = await Promise.all(scopes.map((scope) => visit(at, scope)));
  let made = 0;
  for (let step = 0; step < steps; step++) {
    const who = pick(3);
    const page = writers[who]!;
    const action = pick(10);
    if (action < 5) {
      const places: number[] = [];
      page.editor.state.doc.descendants((node, pos) => {
        if (!node.isTextblock) return true;
        places.push(pos + 1);
        for (const { index } of node.textContent.matchAll(/»/g)) places.push(pos + 2 + index);
        return false;
      });
      made += 1;
      page.type(`«${"abc"[who]}${made}»`, places[pick(places.length)]);
      if (next() < 0.2) page.editor.commands.splitBlock();
    } else if (action === 5) await page.rest();
    else if (action === 6) await page.pull();
    else if (action === 7) at.replies.push(next() < 0.5 ? LOST : (_body, accept) => { accept(); return new TypeError("network"); });
    else if (action === 8) {
      page.device.online = !page.device.online;
      if (page.device.online) await page.again();
    } else {
      // What the state said was on the device is all that may be asked for: the last words are waited for first.
      while (page.session.snapshot().state === "SAVING_LOCAL") await new Promise((resolve) => setTimeout(resolve, 0));
      leaveAt(page);
      writers[who] = await visit(at, scopes[who]!, {}, { online: true, now: page.device.now });
    }
  }
  at.replies.length = 0;
  for (let round = 0; round < 4; round++) for (const page of writers) {
    page.device.online = true;
    await page.rest();
    await page.again();
  }
  const returned = (await Promise.all(writers.map((page) => page.returned()))).flat();
  const end = [new TextDecoder().decode((await at.work.opening()).opened.document), ...returned].join("|");
  const counts = Array.from({ length: made }, (_, i) => end.match(new RegExp(`«[abc]${i + 1}»`, "g"))?.length ?? 0);
  expect(counts, `seed ${seed}`).toEqual(counts.map(() => 1));
  expect(new Set(writers.map((page) => page.text())).size, `seed ${seed}`).toBe(1);
  expect(writers.map((page) => page.session.snapshot().refusal), `seed ${seed}`).toEqual([null, null, null]);
  expect(writers.every((page) => !page.session.snapshot().unconfirmed), `seed ${seed}`).toBe(true);
  for (const page of [...writers]) leaveAt(page);
  return returned.length;
}

describe("21: any order of it all, with tabs closed at any moment", () => {
  const trials = Number(process.env.COLLAB_TRIAL ?? 12);
  const from = Number(process.env.COLLAB_SEED ?? 1);
  it.each([4, 5] as const)("v%i: every word stands exactly once, and every sheet is the same", async (version) => {
    let returned = 0;
    for (let seed = from; seed < from + trials; seed++) returned += await flow(seed, version);
    if (trials > 50) console.log(`v${version}: ${trials} flows, ${returned} texts returned`);
  }, 600_000);
});
