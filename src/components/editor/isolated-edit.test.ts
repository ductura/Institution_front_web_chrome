// @vitest-environment node
import { Editor } from "@tiptap/core";
import { Plugin } from "@tiptap/pm/state";
import { closeHistory } from "@tiptap/pm/history";
import { afterEach, describe, expect, it, vi } from "vitest";
import { drainJournalFor } from "@/client/evidence-session-deps";
import type { OpenedWork } from "@/client/evidence-ingest";
import type { LivePublisher } from "@/client/live-publisher";
import { REVISION_ZERO_V4_JCS, REVISION_ZERO_V4_SHA256 } from "@/domain/document/revision-zero";
import { canonicalizeJcs } from "@/domain/forensics/jcs";
import { createBrowserAcademicReplayer } from "@/domain/forensics/replay/edit-steps-versioned-browser-replayer";
import type { QueuedTransaction } from "@/domain/sync/journal-types";
import { canonicalToTiptapV4, createEditorExtensionsV4 } from "@/editor";
import { createDrainRunner } from "@/lib/sync/drain-runner";
import { createEvidenceTransport, evidenceVerifierFor } from "@/lib/sync/evidence-transport";
import { DOC, DOMAIN, PROFILE, journalKit, server, sha256, trusted } from "@/lib/sync/evidence-test-kit";
import { EvidenceSession, type RestoreLabelAnswer } from "./evidence-session";
import { createIsolatedEdit, editableOrHeld, type IsolatedEditContext } from "./isolated-edit";
import { sheetCandidate } from "./LocalDocument";
import { appChange } from "./origin/origin-tracker";
import { createTextAnchor } from "../../../packages/editor-core/src/document/collaboration";
import { decideSuggestion } from "../../../packages/app/src/host/editor/comments/CommentsHost";
import type { AcceptedProposal } from "../../../packages/app/src/host/editor/comments/suggestions-port";

const { open: openJournal, cleanup } = journalKit("8");
const sessions: EvidenceSession[] = [];
const editors: Editor[] = [];
afterEach(async () => {
  sessions.splice(0).forEach((session) => session.close());
  editors.splice(0).forEach((editor) => editor.destroy());
  vi.restoreAllMocks();
  await cleanup();
});

/** Expire only a held decision. Journal IO, crypto and every later receipt keep the real clock. */
function nextDecisionDeadline() {
  const schedule = globalThis.setTimeout;
  let expire: (() => void) | null = null;
  const clock = vi.spyOn(globalThis, "setTimeout").mockImplementation((callback, ms, ...args) => {
    const timer = schedule(callback, ms, ...args);
    // What is left of the one limit of the whole hold.
    if (ms !== undefined && ms > 15_000 && ms <= 20_000 && expire === null) expire = () => { clearTimeout(timer); callback(...args); };
    return timer;
  });
  return async () => {
    await expect.poll(() => expire !== null).toBe(true);
    clock.mockRestore();
    expire!();
  };
}

async function setup(net = server(0), withinMs = 1000, recordRestore?: (from: number, revision: number) => Promise<RestoreLabelAnswer>,
  onHold?: (held: boolean) => void) {
  const journal = openJournal();
  const work: OpenedWork = {
    documentId: DOC, evidenceProfileId: PROFILE, currentRevision: 0, documentHash: REVISION_ZERO_V4_SHA256,
    headSegmentHash: null, lastSequenceTo: 0, document: new TextEncoder().encode(REVISION_ZERO_V4_JCS),
    evidenceDomainId: DOMAIN, receiptKeys: [trusted.key], submitted: false, schemaVersion: 4, revisionZeroHash: REVISION_ZERO_V4_SHA256,
  };
  let active = true;
  let held = false;
  let writable = true;
  let writerGeneration = 0;
  let online = true;
  let onOnline = () => {};
  const evidence = new EvidenceSession({
    journal, documentId: DOC, schemaVersion: 4, recordRestore,
    open: async () => ({ status: "opened", work }),
    replayer: () => createBrowserAcademicReplayer(4),
    createRunner: (opened, verified) => createDrainRunner<QueuedTransaction>({
      journal: verified ? drainJournalFor(journal, verified) : journal,
      transport: createEvidenceTransport(net.fetchImpl, undefined, verified), verifyFor: evidenceVerifierFor(opened),
    }),
    network: { online: () => online, onOnline: (listener) => { onOnline = listener; return () => {}; } },
  });
  sessions.push(evidence);
  let currentEvidence = evidence;
  const loaded = await evidence.load();
  if (loaded.kind !== "ready" || loaded.document.schemaVersion !== 4) throw Error("v4 opening refused");
  const editor = new Editor({ element: null, extensions: createEditorExtensionsV4(), content: canonicalToTiptapV4(loaded.document) });
  editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
  // Tiptap's headless editor has no mounted view; its transactions are real, but isDestroyed reads true without that view.
  vi.spyOn(editor, "isDestroyed", "get").mockReturnValue(false);
  editors.push(editor);
  let dirty = false;
  let at = Date.parse("2026-12-14T10:00:00Z");
  editor.on("update", () => { evidence.edit(); dirty = true; });
  editor.on("transaction", ({ transaction, appendedTransactions }) => {
    evidence.record([transaction, ...appendedTransactions], undefined, at += 100);
  });
  const flush = async () => {
    if (!dirty) return;
    dirty = false;
    const candidate = sheetCandidate(editor, 4);
    if (!candidate) throw Error("invalid test candidate");
    await evidence.propose(candidate.doc);
  };
  let publisher: LivePublisher | null = null;
  const isolated = createIsolatedEdit({
    read: () => {
      if (!writable) return null;
      const owner = currentEvidence, generation = writerGeneration;
      const available = () => active && writable && generation === writerGeneration && currentEvidence === owner && !editor.isDestroyed;
      return { editor, evidence: owner, publisher, current: () => available() && !held,
        canResumeEditing: available, signedOut: () => !active };
    },
    flush,
    project: (tr) => sheetCandidate({ state: { doc: tr.doc }, getJSON: () => tr.doc.toJSON() }, 4)?.doc ?? null,
    withinMs, pollMs: 1, onHold,
  });
  const type = (text: string) => editor.view.dispatch(editor.state.tr.insertText(text, editor.state.doc.content.size - 1));
  const replace = (text: string) => {
    const tr = editor.state.tr.insertText(text, 1, editor.state.doc.content.size - 1);
    appChange()({ tr } as never);
    return tr;
  };
  return {
    isolated, editor, evidence, flush, type, replace, net, journal, work,
    end: () => { active = false; },
    retire: () => { writable = false; },
    renewWriter: () => { writerGeneration += 1; writable = true; editor.setEditable(true, false); },
    useEvidence: (next: EvidenceSession) => { currentEvidence = next; },
    hold: (value: boolean) => { held = value; },
    network: (value: boolean) => { online = value; if (online) onOnline(); },
    publisher: (value: LivePublisher) => { publisher = value; },
  };
}

const segment = (body: { segments: string[] }) => JSON.parse(Buffer.from(body.segments[0]!, "base64").toString("utf8"));

/** The server has made its one decision, but delivery of that same response is held. */
async function delayedAcceptance(net = server(0)) {
  const s = await setup(net, 20_000);
  s.type("Prije"); await s.flush(); await s.evidence.settled();
  const before = (await s.evidence.boundary())!;
  const suggestionId = "cccccccc-0000-4000-8000-000000000001";
  const nodeId = s.editor.state.doc.firstChild!.attrs.nodeId;
  const replacement = "Prihvaćeno";
  const after = { schemaVersion: 4, sources: [], nodes: [{ type: "paragraph", id: nodeId,
    children: [{ type: "text", text: replacement, marks: [] }] }] };
  const accepted: AcceptedProposal = {
    suggestionId, state: "accepted", baseHash: sha256(new TextEncoder().encode(canonicalizeJcs(before.document))),
    text: canonicalizeJcs(after), change: { source: "teacher-suggestion", suggestionId, nodeId,
      start: 0, end: 5, removed: "Prije", inserted: replacement },
  };
  const suggestion = { id: suggestionId, replacement,
    anchor: createTextAnchor({ nodeId, nodeText: "Prije", start: 0, end: 5 }) };
  let release!: (response?: AcceptedProposal | Error) => void;
  const delivered = new Promise<AcceptedProposal>((resolve, reject) => {
    release = (answer = accepted) => { if (answer instanceof Error) reject(answer); else resolve(answer); };
  });
  const secondId = "cccccccc-0000-4000-8000-000000000002";
  const secondAccepted: AcceptedProposal = { ...accepted, suggestionId: secondId,
    text: canonicalizeJcs({ ...after, nodes: [{ ...after.nodes[0], children: [{ type: "text", text: "Drugi", marks: [] }] }] }),
    change: { ...accepted.change, suggestionId: secondId, inserted: "Drugi" } };
  let finishSecond!: (response?: AcceptedProposal | Error | 409) => void;
  const secondDelivered = new Promise<AcceptedProposal | 409>((resolve, reject) => {
    finishSecond = (answer = secondAccepted) => { if (answer instanceof Error) reject(answer); else resolve(answer); };
  });
  const fetch = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    expect(String(input)).toMatch(/\/suggestions\/accept$/);
    const body = JSON.parse(String(init?.body));
    expect([suggestionId, secondId]).toContain(body.suggestionId);
    expect(Object.keys(body)).toEqual(["suggestionId"]);
    const answer = await (body.suggestionId === suggestionId ? delivered : secondDelivered);
    return new Response(JSON.stringify(answer === 409 ? { error: "conflict" } : answer),
      { status: answer === 409 ? 409 : 200, headers: { "content-type": "application/json" } });
  });
  s.publisher({
    offer: () => {}, confirmed: () => true,
    start: () => {}, stop: () => {}, halted: () => null, rejected: () => false,
  });
  const ref = { current: s.editor };
  let active = true;
  const changed = vi.fn();
  const watch = vi.spyOn(s.editor, "on"), unwatch = vi.spyOn(s.editor, "off");
  const expireDecision = nextDecisionDeadline();
  const outcome = decideSuggestion(ref, suggestion, "accept", false, () => active, changed, s.isolated);
  await expect.poll(() => fetch.mock.calls.length).toBe(1);
  // The actual IsolatedEdit deadline expires; its old apply capability must remain invalid.
  await expireDecision();
  await expect.poll(() => s.editor.isEditable).toBe(true);
  const observer = watch.mock.calls.find(([event]) => event === "transaction")![1];
  const beginSecond = () => decideSuggestion(ref, { ...suggestion, id: secondId, replacement: "Drugi" },
    "accept", false, () => active, () => {}, s.isolated);
  return { ...s, ref, before, accepted, outcome, fetch, release, changed, beginSecond, finishSecond, observer, unwatch,
    signOut: () => { active = false; s.end(); } };
}

describe("a late acceptance through the real host, isolated editor and evidence journal", () => {
  it("recovers the one valid late response on its unchanged boundary and verifies exactly its new receipt", async () => {
    const s = await delayedAcceptance();
    expect(s.editor.state.doc.textContent).toBe("Prije");
    expect(s.net.calls).toHaveLength(1);
    s.release();
    expect(await s.outcome).toBe("ok");
    expect(s.fetch).toHaveBeenCalledOnce();
    expect(s.changed).toHaveBeenCalledOnce();
    expect(s.editor.state.doc.textContent).toBe("Prihvaćeno");
    expect(s.editor.isEditable).toBe(true);
    expect(s.net.calls).toHaveLength(2);
    expect(s.net.calls[1]!.body.baseRevision).toBe(s.before.revision);
    expect(Buffer.from(s.net.calls[1]!.body.document, "base64").toString("utf8")).toBe(s.accepted.text);
    expect(segment(s.net.calls[1]!.body).events).toHaveLength(1);
    const boundary = (await s.evidence.boundary())!;
    expect(boundary.revision).toBe(s.before.revision + 1);
    expect(boundary.segmentHash).not.toBe(s.before.segmentHash);
    expect(s.evidence.snapshot()).toMatchObject({ receiptVerified: true, stopped: false, failure: null });
  });

  it.each(["conflict", "transport"] as const)("keeps A's valid answer while B holds the editor and then ends with %s", async (failure) => {
    const s = await delayedAcceptance();
    const second = s.beginSecond();
    await expect.poll(() => s.fetch.mock.calls.length).toBe(2);
    expect(s.editor.isEditable).toBe(false);
    s.release();
    await new Promise<void>((resolve) => setImmediate(resolve));
    expect(s.editor.state.doc.textContent).toBe("Prije");
    s.finishSecond(failure === "conflict" ? 409 : new TypeError("B response lost"));
    expect(await second).toBe(failure === "conflict" ? "conflict" : "unavailable");
    expect(await s.outcome).toBe("ok");
    expect(s.editor.state.doc.textContent).toBe("Prihvaćeno");
    expect(s.fetch).toHaveBeenCalledTimes(2);
    expect(s.net.calls).toHaveLength(2);
    expect(segment(s.net.calls[1]!.body).events).toHaveLength(1);
    expect(s.net.calls[1]!.body.baseRevision).toBe(s.before.revision);
    expect(Buffer.from(s.net.calls[1]!.body.document, "base64").toString("utf8")).toBe(s.accepted.text);
    expect((await s.evidence.boundary())?.revision).toBe(s.before.revision + 1);
    expect(s.evidence.snapshot().receiptVerified).toBe(true);
    expect(s.changed).toHaveBeenCalledOnce();
  });

  it.each([false, true])("cancels A after B changes the document, including a following Undo (%s)", async (undo) => {
    const s = await delayedAcceptance();
    const second = s.beginSecond();
    await expect.poll(() => s.fetch.mock.calls.length).toBe(2);
    s.release();
    await new Promise<void>((resolve) => setImmediate(resolve));
    s.finishSecond();
    expect(await second).toBe("ok");
    expect(s.editor.state.doc.textContent).toBe("Drugi");
    if (undo) {
      expect(s.editor.commands.undo()).toBe(true);
      expect(s.editor.state.doc.textContent).toBe("Prije");
      await s.flush(); await s.evidence.settled();
    }
    expect(await s.outcome).toBe("conflict");
    expect(s.editor.state.doc.textContent).toBe(undo ? "Prije" : "Drugi");
    expect(s.net.calls).toHaveLength(undo ? 3 : 2);
    expect(s.fetch).toHaveBeenCalledTimes(2);
  });

  it("resumes A after B times out and never applies B's later answer over A", async () => {
    const s = await delayedAcceptance();
    const expireSecond = nextDecisionDeadline();
    const second = s.beginSecond();
    await expect.poll(() => s.fetch.mock.calls.length).toBe(2);
    s.release();
    await new Promise<void>((resolve) => setImmediate(resolve));
    await expireSecond();
    expect(await s.outcome).toBe("ok");
    s.finishSecond();
    expect(await second).toBe("conflict");
    expect(s.editor.state.doc.textContent).toBe("Prihvaćeno");
    expect(s.fetch).toHaveBeenCalledTimes(2);
    expect(s.net.calls).toHaveLength(2);
    expect((await s.evidence.boundary())?.revision).toBe(s.before.revision + 1);
  });

  it("retains a valid answer through a preview without locking the editor, and ignores selection-only moves", async () => {
    const s = await delayedAcceptance();
    s.hold(true);
    let finished = false;
    void s.outcome.then(() => { finished = true; });
    s.release();
    await new Promise<void>((resolve) => setImmediate(resolve));
    s.editor.commands.setTextSelection(1);
    expect(s.editor.isEditable).toBe(true);
    expect(s.editor.state.doc.textContent).toBe("Prije");
    expect(finished).toBe(false);
    s.hold(false);
    expect(await s.outcome).toBe("ok");
    expect(s.editor.state.doc.textContent).toBe("Prihvaćeno");
    expect(s.fetch).toHaveBeenCalledOnce();
    expect(s.net.calls).toHaveLength(2);
  });

  it("retries only the fresh validation when a preview begins during its asynchronous hash", async () => {
    const s = await delayedAcceptance();
    const digest = globalThis.crypto.subtle.digest.bind(globalThis.crypto.subtle);
    let reached = false, finish!: () => void;
    const held = new Promise<void>((resolve) => { finish = resolve; });
    vi.spyOn(globalThis.crypto.subtle, "digest").mockImplementation(async (algorithm, bytes) => {
      const answer = await digest(algorithm, bytes);
      if (!reached && new TextDecoder().decode(bytes) === canonicalizeJcs(s.before.document)) {
        reached = true;
        await held;
      }
      return answer;
    });
    s.release();
    await expect.poll(() => reached).toBe(true);
    expect(s.editor.isEditable).toBe(false);
    // A panel drawn during the hold must not take the work for a submitted one (it hid the import dialog).
    expect(editableOrHeld(s.editor)).toBe(true);
    s.hold(true);
    finish();
    await expect.poll(() => s.editor.isEditable).toBe(true);
    expect(s.editor.state.doc.textContent).toBe("Prije");
    expect(s.net.calls).toHaveLength(1);
    s.hold(false);
    expect(await s.outcome).toBe("ok");
    expect(s.editor.state.doc.textContent).toBe("Prihvaćeno");
    expect(s.fetch).toHaveBeenCalledOnce();
    expect(s.net.calls).toHaveLength(2);
  });

  it.each(["sign-out", "unmount", "writer", "evidence", "editor"] as const)("cancels waiting A and removes its observer after %s invalidates ownership", async (change) => {
    const s = await delayedAcceptance();
    const second = s.beginSecond();
    await expect.poll(() => s.fetch.mock.calls.length).toBe(2);
    s.release();
    await new Promise<void>((resolve) => setImmediate(resolve));
    if (change === "sign-out") s.signOut();
    else if (change === "unmount") s.retire();
    else if (change === "writer") { s.retire(); s.renewWriter(); }
    else if (change === "evidence") s.useEvidence((await setup()).evidence);
    else s.ref.current = (await setup()).editor;
    expect(await s.outcome).toBe(change === "sign-out" ? "signedOut" : "conflict");
    expect(s.unwatch).toHaveBeenCalledWith("transaction", s.observer);
    s.finishSecond(409);
    expect(await second).not.toBe("ok");
    s.renewWriter();
    expect(s.editor.state.doc.textContent).toBe("Prije");
    expect(s.net.calls).toHaveLength(1);
    expect(s.fetch).toHaveBeenCalledTimes(2);
  });

  it("never retries an accepted transaction that dispatched but returned false after an appended change", async () => {
    const s = await delayedAcceptance();
    let applied = 0;
    s.editor.registerPlugin(new Plugin({
      appendTransaction: (transactions, _before, state) => {
        if (!transactions.some((tr) => tr.getMeta("ductura:suggestion-accept"))) return null;
        applied += 1;
        s.hold(true);
        return state.tr.insertText(" dodatak", state.doc.content.size - 1);
      },
    }));
    s.release();
    expect(await s.outcome).toBe("pending");
    await s.evidence.settled();
    s.hold(false);
    expect(s.editor.state.doc.textContent).toBe("Prihvaćeno dodatak");
    expect(applied).toBe(1);
    expect(s.fetch).toHaveBeenCalledOnce();
    expect(s.net.calls).toHaveLength(2);
  });

  it("allows an unrelated editor to finish while A awaits B's release", async () => {
    const s = await delayedAcceptance();
    const other = await setup();
    const second = s.beginSecond();
    await expect.poll(() => s.fetch.mock.calls.length).toBe(2);
    s.release();
    expect((await other.isolated.run(async (context) => context.apply(other.replace("Drugi rad")))).kind).toBe("confirmed");
    expect(other.editor.state.doc.textContent).toBe("Drugi rad");
    expect(s.editor.state.doc.textContent).toBe("Prije");
    s.finishSecond(409);
    expect(await second).toBe("conflict");
    expect(await s.outcome).toBe("ok");
    expect(s.fetch).toHaveBeenCalledTimes(2);
  });

  it("invalidates an already retained answer after an appended edit and Undo while previewing", async () => {
    const s = await delayedAcceptance();
    s.hold(true);
    s.release();
    await new Promise<void>((resolve) => setImmediate(resolve));
    s.editor.registerPlugin(new Plugin({
      appendTransaction: (transactions, _before, state) => transactions.some((tr) => tr.getMeta("preview-test-edit"))
        ? state.tr.insertText(" dodatak", state.doc.content.size - 1) : null,
    }));
    s.editor.view.dispatch(closeHistory(s.editor.state.tr).setMeta("preview-test-edit", true));
    expect(s.editor.state.doc.textContent).toBe("Prije dodatak");
    expect(s.editor.commands.undo()).toBe(true);
    expect(canonicalizeJcs(sheetCandidate(s.editor, 4)!.doc)).toBe(canonicalizeJcs(s.before.document));
    await s.flush(); await s.evidence.settled();
    const commits = s.net.calls.length;
    expect(await s.outcome).toBe("conflict");
    s.hold(false);
    expect(s.editor.state.doc.textContent).toBe("Prije");
    expect(s.net.calls).toHaveLength(commits);
    expect(s.fetch).toHaveBeenCalledOnce();
    expect(s.unwatch).toHaveBeenCalledWith("transaction", s.observer);
  });

  it("does not retry unknown read-only state as though it were a temporary isolation", async () => {
    const s = await delayedAcceptance();
    s.editor.setEditable(false, false);
    s.release();
    expect(await s.outcome).toBe("unavailable");
    expect(s.unwatch).toHaveBeenCalledWith("transaction", s.observer);
    s.editor.setEditable(true, false);
    expect(s.editor.state.doc.textContent).toBe("Prije");
    expect(s.net.calls).toHaveLength(1);
    expect(s.fetch).toHaveBeenCalledOnce();
  });

  it("keeps an offline recovered edit pending and later verifies only its own receipt without another accept POST", async () => {
    const s = await delayedAcceptance();
    s.network(false);
    s.release();
    await expect.poll(() => s.editor.state.doc.textContent).toBe("Prihvaćeno");
    expect(await s.outcome).toBe("pending");
    expect(s.net.calls).toHaveLength(1);
    expect(await s.evidence.boundary()).toBeNull();
    s.network(true);
    await s.evidence.settled();
    expect(s.fetch).toHaveBeenCalledOnce();
    expect(s.net.calls).toHaveLength(2);
    expect(segment(s.net.calls[1]!.body).events).toHaveLength(1);
    expect(Buffer.from(s.net.calls[1]!.body.document, "base64").toString("utf8")).toBe(s.accepted.text);
    const boundary = (await s.evidence.boundary())!;
    expect(boundary.revision).toBe(s.before.revision + 1);
    expect(boundary.segmentHash).toBe(s.net.calls[1]!.body.segments.map((value) => sha256(Buffer.from(value, "base64")))[0]);
    expect(s.evidence.snapshot().receiptVerified).toBe(true);
  }, 30_000);

  it.each(["typing", "undo"] as const)("never applies after intervening %s, even when the text returns", async (change) => {
    const s = await delayedAcceptance();
    s.editor.view.dispatch(closeHistory(s.editor.state.tr));
    s.type(" kasnije");
    if (change === "undo") {
      expect(s.editor.commands.undo()).toBe(true);
      expect(canonicalizeJcs(sheetCandidate(s.editor, 4)!.doc)).toBe(canonicalizeJcs(s.before.document));
    }
    await s.flush(); await s.evidence.settled();
    const text = s.editor.state.doc.textContent, commits = s.net.calls.length;
    s.release();
    expect(await s.outcome).not.toBe("ok");
    expect(s.editor.state.doc.textContent).toBe(text);
    expect(s.net.calls).toHaveLength(commits);
    expect(s.fetch).toHaveBeenCalledOnce();
  });

  it.each(["revision", "segmentHash", "localSeq"] as const)("does not reuse the original bytes with a different %s boundary", async (field) => {
    const s = await delayedAcceptance();
    const boundary = s.evidence.boundary.bind(s.evidence);
    vi.spyOn(s.evidence, "boundary").mockImplementation(async () => {
      const read = await boundary();
      return read && { ...read, [field]: field === "segmentHash" ? "f".repeat(64) : Number(read[field]) + 1 };
    });
    s.release();
    expect(await s.outcome).not.toBe("ok");
    expect(s.editor.state.doc.textContent).toBe("Prije");
    expect(s.net.calls).toHaveLength(1);
    expect(s.fetch).toHaveBeenCalledOnce();
  });

  it.each(["sign-out", "replacement"] as const)("does not apply after editor/session %s", async (change) => {
    const s = await delayedAcceptance();
    if (change === "sign-out") s.signOut();
    else s.ref.current = (await setup()).editor;
    s.release();
    expect(await s.outcome).not.toBe("ok");
    expect(s.editor.state.doc.textContent).toBe("Prije");
    expect(s.net.calls).toHaveLength(1);
    expect(s.fetch).toHaveBeenCalledOnce();
  });

  it.each(["base", "suggestion", "bytes"] as const)("refuses a late response with different %s", async (field) => {
    const s = await delayedAcceptance();
    s.release(field === "base" ? { ...s.accepted, baseHash: "f".repeat(64) }
      : field === "suggestion" ? { ...s.accepted, suggestionId: "cccccccc-0000-4000-8000-000000000002" }
      : { ...s.accepted, text: ` ${s.accepted.text}` });
    expect(await s.outcome).not.toBe("ok");
    expect(s.editor.state.doc.textContent).toBe("Prije");
    expect(s.net.calls).toHaveLength(1);
    expect(s.fetch).toHaveBeenCalledOnce();
  });

  it("does not claim confirmation if the recovered edit receives a receipt for another segment", async () => {
    const s = await delayedAcceptance(server(0, (body, accept) => accept(body), (body, accept) => accept(body, { segmentHash: "a".repeat(64) })));
    s.release();
    expect(await s.outcome).toBe("pending");
    expect(s.editor.state.doc.textContent).toBe("Prihvaćeno");
    expect(s.evidence.snapshot().receiptVerified).toBe(false);
    expect(await s.evidence.boundary()).toBeNull();
    expect(s.fetch).toHaveBeenCalledOnce();
  });

  it("never infers acceptance or resends its POST when the response is lost", async () => {
    const s = await delayedAcceptance();
    s.release(new TypeError("response lost"));
    expect(await s.outcome).not.toBe("ok");
    expect(s.editor.state.doc.textContent).toBe("Prije");
    expect(s.net.calls).toHaveLength(1);
    expect(s.fetch).toHaveBeenCalledOnce();
  });
});

describe("isolated special edits through real v4 evidence and signed receipts", () => {
  it("consumes a retained continuation once even when callers request it concurrently and again after confirmation", async () => {
    const s = await setup();
    let resume!: IsolatedEditContext["resume"];
    expect((await s.isolated.run(async (context) => { resume = context.resume; return true; })).kind).toBe("unchanged");
    const apply = vi.fn(async (context: IsolatedEditContext) => context.apply(s.replace("Samo jednom")));
    const first = resume(apply, () => true);
    const duplicate = resume(apply, () => true);
    expect((await first).kind).toBe("confirmed");
    expect((await duplicate).kind).toBe("conflict");
    expect(await resume(apply, () => true)).toEqual({ kind: "conflict", applied: true });
    expect(apply).toHaveBeenCalledOnce();
    expect(s.editor.state.doc.textContent).toBe("Samo jednom");
    expect(s.net.calls).toHaveLength(1);
  });

  it("separates preceding typing, the application and following typing into three exact revisions", async () => {
    const s = await setup();
    s.type("Prije");
    const result = await s.isolated.run(async (context) => {
      expect(context.before.revision).toBe(1);
      expect(context.editor.isEditable).toBe(false);
      const tr = s.replace("Prihvaćeno");
      expect(context.apply(tr)).toBe(true);
      return "applied";
    });
    expect(result.kind).toBe("confirmed");
    if (result.kind !== "confirmed") throw Error(result.kind);
    expect(result.after.revision).toBe(2);
    expect(result.after.segmentHash).toMatch(/^[a-f0-9]{64}$/);
    expect(canonicalizeJcs(result.after.document)).toBe(canonicalizeJcs(sheetCandidate(s.editor, 4)!.doc));
    s.type(" poslije");
    await s.flush();
    await s.evidence.settled();
    expect(s.net.calls).toHaveLength(3);
    expect(s.net.calls.map((call) => call.body.baseRevision)).toEqual([0, 1, 2]);
    expect(segment(s.net.calls[1]!.body).events).toHaveLength(1);
    expect(segment(s.net.calls[1]!.body).events[0].source).toBe("unattributed");
    expect(JSON.parse(Buffer.from(s.net.calls[1]!.body.document, "base64").toString("utf8"))).toEqual(result.after.document);
    expect(s.editor.isEditable).toBe(true);
    expect(s.evidence.snapshot()).toMatchObject({ receiptVerified: true, stopped: false, failure: null });
  });

  it("blocks concurrent programmatic changes and a second action while awaiting the remote decision", async () => {
    const s = await setup();
    let release!: () => void;
    let entered!: () => void;
    const ready = new Promise<void>((resolve) => { entered = resolve; });
    const held = new Promise<void>((resolve) => { release = resolve; });
    const first = s.isolated.run(async (context) => {
      entered();
      await held;
      return context.apply(s.replace("Jedna promjena"));
    });
    await ready;
    s.type("ne smije ući");
    expect(s.editor.state.doc.textContent).toBe("");
    expect(await s.isolated.run(async () => true)).toEqual({ kind: "unavailable", applied: false });
    release();
    expect((await first).kind).toBe("confirmed");
    expect(s.editor.state.doc.textContent).toBe("Jedna promjena");
    expect(s.net.calls).toHaveLength(1);
  });

  it("holds the sheet for one limit in all, however many slow answers it waits for, and keeps what was typed", async () => {
    const LIMIT = 600;
    const slow = () => new Promise<void>((resolve) => setTimeout(resolve, LIMIT * 0.7));
    const holds: [boolean, number][] = [];
    const s = await setup(server(0, async (body, accept) => { await slow(); return accept(body); },
      async (body, accept) => { await slow(); return accept(body); }), LIMIT, undefined, (held) => holds.push([held, performance.now()]));
    s.type("Otipkano prije");
    // The boundary takes most of the limit, the decision would take as much again.
    const result = await s.isolated.run(async (context) => { await slow(); return context.apply(s.replace("Zakašnjelo")); });
    expect(result).toEqual({ kind: "unavailable", applied: false });
    expect(holds.map(([held]) => held)).toEqual([true, false]);
    expect(holds[1]![1] - holds[0]![1]).toBeLessThan(LIMIT * 1.35);
    expect(s.editor.isEditable).toBe(true);
    s.type(" i poslije"); await s.flush(); await s.evidence.settled();
    expect(s.editor.state.doc.textContent).toBe("Otipkano prije i poslije");
    expect(JSON.stringify((await s.evidence.boundary())!.document)).toContain("Otipkano prije i poslije");
  });

  it("gives the sheet back at once when the edit is no longer wanted, and its late answer changes nothing", async () => {
    const s = await setup(undefined, 20_000);
    let wanted = true;
    let answer!: () => void;
    let late: boolean | null = null;
    const running = s.isolated.run(async (context) => {
      await new Promise<void>((resolve) => { answer = resolve; });
      late = context.apply(s.replace("Zakašnjelo"));
    }, { wanted: () => wanted });
    await expect.poll(() => answer !== undefined).toBe(true);
    expect(s.editor.isEditable).toBe(false);
    wanted = false;
    expect(await running).toEqual({ kind: "unavailable", applied: false });
    expect(s.editor.isEditable).toBe(true);
    s.type("Nastavak"); await s.flush(); await s.evidence.settled();
    answer();
    await expect.poll(() => late).toBe(false);
    expect(s.editor.state.doc.textContent).toBe("Nastavak");
  });

  it("waits for the exact live document before asking for a suggestion", async () => {
    const s = await setup(undefined, 20);
    expect(s.editor.isEditable).toBe(true);
    expect(await s.evidence.boundary(), JSON.stringify(s.evidence.snapshot())).not.toBeNull();
    let accepted = false;
    let offered = "";
    s.publisher({ offer: (document) => { offered = canonicalizeJcs(document); }, confirmed: (document) => accepted && canonicalizeJcs(document) === offered } as LivePublisher);
    let called = false;
    expect(await s.isolated.run(async () => { called = true; }, { publishBefore: true })).toEqual({ kind: "unavailable", applied: false });
    expect(called).toBe(false);
    accepted = true;
    expect((await s.isolated.run(async () => { called = true; return false; }, { publishBefore: true })).kind).toBe("unchanged");
    expect(called).toBe(true);
    expect(s.net.calls).toHaveLength(0);
  });

  it("a pending action follows its own verified receipt even while a later edit still waits", async () => {
    let releaseFirst!: () => void;
    let releaseSecond!: () => void;
    const first = new Promise<void>((resolve) => { releaseFirst = resolve; });
    const second = new Promise<void>((resolve) => { releaseSecond = resolve; });
    const net = server(0, async (body, accept) => { await first; return accept(body); }, async (body, accept) => { await second; return accept(body); });
    const s = await setup(net, 20);
    const result = await s.isolated.run(async (context) => context.apply(s.replace("Vraćena verzija")));
    expect(result.kind).toBe("pending");
    if (result.kind !== "pending") throw Error(result.kind);
    expect(await result.receipt()).toBe("waiting");
    s.type(" kasnije");
    await s.flush();
    releaseFirst();
    await expect.poll(() => result.receipt(), { timeout: 1000 }).toBe("confirmed");
    expect(s.evidence.snapshot().unconfirmed).toBe(true);
    expect(result.target.revision).toBe(1);
    releaseSecond();
    await s.evidence.settled();
    expect((await s.evidence.boundary())?.revision).toBe(2);
  });

  it("keeps the exact receipt observer through a temporary preview hold", async () => {
    let release!: () => void;
    const response = new Promise<void>((resolve) => { release = resolve; });
    const s = await setup(server(0, async (body, accept) => { await response; return accept(body); }), 20);
    const result = await s.isolated.run(async (context) => context.apply(s.replace("Potvrda tijekom pregleda")));
    expect(result.kind).toBe("pending");
    if (result.kind !== "pending") throw Error(result.kind);
    s.hold(true);
    expect(await result.receipt()).toBe("waiting");
    release(); await s.evidence.settled();
    s.hold(false);
    expect(await result.receipt()).toBe("confirmed");
    expect(result.target.revision).toBe(1);
    expect(s.net.calls).toHaveLength(1);
  });

  it("a mismatched signed receipt never confirms the special edit", async () => {
    const s = await setup(server(0, (body, accept) => accept(body, { segmentHash: "a".repeat(64) })), 20);
    const result = await s.isolated.run(async (context) => context.apply(s.replace("Sačuvani tekst")));
    expect(result.kind).not.toBe("confirmed");
    expect(s.evidence.snapshot().receiptVerified).toBe(false);
    expect(s.editor.state.doc.textContent).toBe("Sačuvani tekst");
    expect(await s.evidence.boundary()).toBeNull();
  });

  it("does not invent a revision or a restore event for a byte-identical document", async () => {
    const s = await setup();
    s.type("Isti sadržaj");
    await s.flush();
    await s.evidence.settled();
    const result = await s.isolated.run(async (context) => context.apply(s.replace("Isti sadržaj")));
    expect(result.kind).toBe("unchanged");
    if (result.kind !== "unchanged") throw Error(result.kind);
    expect(result.value).toBe(false);
    expect(result.before.revision).toBe(1);
    expect(s.net.calls).toHaveLength(1);
  });

  it("keeps and immediately saves an appended mutation, but never claims the proposed exact change was accepted", async () => {
    const s = await setup();
    s.editor.registerPlugin(new Plugin({
      appendTransaction: (transactions, _before, state) => transactions.some((tr) => tr.getMeta("append-test"))
        ? state.tr.insertText(" dodatak", state.doc.content.size - 1) : null,
    }));
    const result = await s.isolated.run(async (context) => {
      expect(context.apply(s.replace("Promjena").setMeta("append-test", true))).toBe(false);
      return false;
    });
    expect(result).toEqual({ kind: "unavailable", applied: true });
    await s.evidence.settled();
    expect(s.editor.state.doc.textContent).toBe("Promjena dodatak");
    expect(s.net.calls).toHaveLength(1);
    expect(s.evidence.snapshot()).toMatchObject({ receiptVerified: true, stopped: false, failure: null });
  });

  it("a changed sign-in during the decision never applies or re-enables the old sheet", async () => {
    const s = await setup();
    expect(await s.isolated.run(async (context) => {
      s.end();
      expect(context.apply(s.replace("Ne pripada ovoj prijavi"))).toBe(false);
    })).toEqual({ kind: "signedOut", applied: false });
    expect(s.editor.state.doc.textContent).toBe("");
    expect(s.editor.isEditable).toBe(false);
    expect(s.net.calls).toHaveLength(0);
  });

  it("restores the same editor's editability after a preview holds an awaited decision", async () => {
    const s = await setup();
    const result = await s.isolated.run(async (context) => {
      s.hold(true);
      expect(context.apply(s.replace("Zakašnjela odluka"))).toBe(false);
    });
    expect(result).toEqual({ kind: "unavailable", applied: false });
    s.hold(false);
    expect(s.editor.isEditable).toBe(true);
    s.type("Nastavak pisanja"); await s.flush(); await s.evidence.settled();
    expect(s.editor.state.doc.textContent).toBe("Nastavak pisanja");
    expect(s.net.calls).toHaveLength(1);
  });

  it("saves an applied restore and its durable intent before a synchronous preview hold releases the editor", async () => {
    const s = await setup(server(0), 1000, async () => "retry" as const);
    s.type("Prva verzija"); await s.flush(); await s.evidence.settled();
    s.type(" novije"); await s.flush(); await s.evidence.settled();
    const result = await s.isolated.run(async (context) => {
      expect(context.apply(s.replace("Prva verzija"))).toBe(true);
      s.hold(true);
    }, { restoreFromRevision: 1 });
    expect(result).toEqual({ kind: "unavailable", applied: true });
    await s.evidence.settled();
    expect(s.net.calls).toHaveLength(3);
    expect(await s.journal.readRestoreIntents(DOC, (await s.journal.readVerifiedWork(DOC))!)).toMatchObject([
      { fromRevision: 1, confirmedRevision: 3 },
    ]);
    s.hold(false);
    expect(s.editor.isEditable).toBe(true);
  });

  it("releases a stalled decision and refuses its late transaction after later typing", async () => {
    const s = await setup(server(0), 20);
    let release!: () => void;
    const response = new Promise<void>((resolve) => { release = resolve; });
    let lateAttempted = false;
    const result = await s.isolated.run(async (context) => {
      await response;
      expect(context.current()).toBe(false);
      expect(context.apply(s.replace("Zakašnjeli prijedlog"))).toBe(false);
      lateAttempted = true;
    });
    expect(result).toEqual({ kind: "unavailable", applied: false });
    expect(s.editor.isEditable).toBe(true);
    s.type("Nastavak pisanja"); await s.flush(); await s.evidence.settled();
    release();
    await expect.poll(() => lateAttempted).toBe(true);
    expect(s.editor.state.doc.textContent).toBe("Nastavak pisanja");
    expect(s.net.calls).toHaveLength(1);
  });

  it.each([undefined, 1])("keeps an isolated edit separate after the first local read aborts (restore source %s)", async (restoreFromRevision) => {
    const labels: number[][] = [];
    const s = await setup(server(0), 1000, async (from, revision) => { labels.push([from, revision]); return "recorded" as const; });
    s.type("Ranija verzija"); await s.flush(); await s.evidence.settled();
    s.type(" novije"); await s.flush(); await s.evidence.settled();
    const read = s.journal.readEvidence.bind(s.journal);
    let abort = false;
    vi.spyOn(s.journal, "readEvidence").mockImplementation(async (...args) => {
      if (abort) { abort = false; throw Object.assign(new Error("local read aborted"), { name: "AbortError" }); }
      return read(...args);
    });
    const result = await s.isolated.run(async (context) => {
      expect(context.apply(s.replace("Ranija verzija"))).toBe(true);
      abort = true;
    }, { restoreFromRevision });
    expect(result).toEqual({ kind: "unavailable", applied: true });
    s.type(" kasnije pisanje"); await s.flush(); await s.evidence.settled();
    expect(s.net.calls).toHaveLength(4);
    expect(segment(s.net.calls[2]!.body).events).toHaveLength(1);
    expect(segment(s.net.calls[3]!.body).events).toHaveLength(1);
    const third = Buffer.from(s.net.calls[2]!.body.document, "base64").toString("utf8");
    const fourth = Buffer.from(s.net.calls[3]!.body.document, "base64").toString("utf8");
    expect(third).toContain("Ranija verzija");
    expect(third).not.toContain("kasnije pisanje");
    expect(fourth).toContain("kasnije pisanje");
    if (restoreFromRevision !== undefined) await expect.poll(() => labels).toEqual([[1, 3]]);
    else expect(labels).toEqual([]);
  });

  it("recovers a verified restore label after the page closes without writing the document again", async () => {
    const calls: number[][] = [];
    const s = await setup(server(0), 1000, async (from, revision) => { calls.push([from, revision]); return "retry" as const; });
    s.type("Ranija verzija");
    await s.flush(); await s.evidence.settled();
    s.type(" s izmjenom");
    await s.flush(); await s.evidence.settled();
    const result = await s.isolated.run(async (context) => context.apply(s.replace("Ranija verzija")), { restoreFromRevision: 1 });
    expect(result.kind).toBe("confirmed");
    if (result.kind !== "confirmed") throw Error(result.kind);
    expect(await result.recordRestore?.()).toBe("waiting");
    const opening = (await s.journal.readVerifiedWork(DOC))!;
    expect(await s.journal.readRestoreIntents(DOC, opening)).toMatchObject([
      { fromRevision: 1, confirmedRevision: 3, segmentHash: result.after.segmentHash },
    ]);
    expect(await s.evidence.heldRows()).toBe(1);
    s.evidence.close();
    const document = new TextEncoder().encode(canonicalizeJcs(result.after.document));
    const work: OpenedWork = { ...s.work, currentRevision: 3, document, documentHash: sha256(document),
      headSegmentHash: result.after.segmentHash, lastSequenceTo: segment(s.net.calls[2]!.body).sequenceTo };
    const reopened = new EvidenceSession({
      journal: s.journal, documentId: DOC, schemaVersion: 4,
      open: async () => ({ status: "opened", work }), replayer: () => createBrowserAcademicReplayer(4),
      createRunner: (opened, verified) => createDrainRunner<QueuedTransaction>({
        journal: drainJournalFor(s.journal, verified!), transport: createEvidenceTransport(s.net.fetchImpl, undefined, verified),
        verifyFor: evidenceVerifierFor(opened),
      }),
      recordRestore: async (from, revision) => { calls.push([from, revision]); return "recorded" as const; },
      network: { online: () => true, onOnline: () => () => {} },
    });
    sessions.push(reopened);
    expect((await reopened.load()).kind).toBe("ready");
    await expect.poll(async () => s.journal.readRestoreIntents(DOC, (await s.journal.readVerifiedWork(DOC))!)).toEqual([]);
    expect(calls.length).toBeGreaterThanOrEqual(2);
    expect(calls.every((call) => call[0] === 1 && call[1] === 3)).toBe(true);
    expect(s.net.calls).toHaveLength(3);
    expect(await reopened.heldRows()).toBe(0);
  });

  it("lets go of a label the server will never take, so later labels go on and sign-out holds no work", async () => {
    const calls: number[][] = [];
    // The first label is refused for good (no matching revision, 404, 422); every later one is taken.
    const s = await setup(server(0), 1000, async (from, revision) => {
      calls.push([from, revision]);
      return revision === 3 ? "final" as const : "recorded" as const;
    });
    s.type("Prva verzija"); await s.flush(); await s.evidence.settled();
    s.type(" novije"); await s.flush(); await s.evidence.settled();
    const a = await s.isolated.run(async (context) => context.apply(s.replace("Prva verzija")), { restoreFromRevision: 1 });
    expect(a.kind).toBe("confirmed");
    if (a.kind !== "confirmed") throw Error(a.kind);
    // Not taken, so never reported as recorded; the intent is let go and the answer is final, not "waiting".
    expect(await a.recordRestore?.()).toBe("refused");
    await expect.poll(async () => s.journal.readRestoreIntents(DOC, (await s.journal.readVerifiedWork(DOC))!)).toEqual([]);
    expect(await s.evidence.heldRows()).toBe(0);
    const b = await s.isolated.run(async (context) => context.apply(s.replace("Prva verzija novije")), { restoreFromRevision: 2 });
    expect(b.kind).toBe("confirmed");
    if (b.kind !== "confirmed") throw Error(b.kind);
    expect(await b.recordRestore?.()).toBe("confirmed");
    expect(calls.filter(([, revision]) => revision === 3)).toHaveLength(1);
    expect(calls).toContainEqual([2, 4]);
    expect(await s.evidence.heldRows()).toBe(0);
    s.evidence.close();
    await expect(s.journal.destroyForLogout()).resolves.toBeUndefined();
  });

  it("keeps asking a label the server could not answer now (control)", async () => {
    const s = await setup(server(0), 1000, async () => "retry" as const);
    s.type("Prva verzija"); await s.flush(); await s.evidence.settled();
    s.type(" novije"); await s.flush(); await s.evidence.settled();
    const a = await s.isolated.run(async (context) => context.apply(s.replace("Prva verzija")), { restoreFromRevision: 1 });
    expect(a.kind).toBe("confirmed");
    if (a.kind !== "confirmed") throw Error(a.kind);
    expect(await a.recordRestore?.()).toBe("waiting");
    expect(await s.journal.readRestoreIntents(DOC, (await s.journal.readVerifiedWork(DOC))!)).toMatchObject([
      { fromRevision: 1, confirmedRevision: 3 },
    ]);
    expect(await s.evidence.heldRows()).toBe(1);
    s.evidence.close();
    await expect(s.journal.destroyForLogout()).rejects.toMatchObject({ code: "unsynced_work" });
  });

  it("drains a second verified restore arriving while the first annotation is in flight without another UI trigger", async () => {
    const calls: number[][] = [];
    let releaseFirst!: () => void;
    const first = new Promise<void>((resolve) => { releaseFirst = resolve; });
    const s = await setup(server(0), 1000, async (from, revision) => {
      calls.push([from, revision]);
      if (revision === 3) await first;
      return "recorded" as const;
    });
    s.type("Prva verzija"); await s.flush(); await s.evidence.settled();
    s.type(" novije"); await s.flush(); await s.evidence.settled();
    const a = await s.isolated.run(async (context) => context.apply(s.replace("Prva verzija")), { restoreFromRevision: 1 });
    expect(a.kind).toBe("confirmed");
    await expect.poll(() => calls).toEqual([[1, 3]]);
    const b = await s.isolated.run(async (context) => context.apply(s.replace("Prva verzija novije")), { restoreFromRevision: 2 });
    expect(b.kind).toBe("confirmed");
    expect(calls).toEqual([[1, 3]]);
    releaseFirst();
    await expect.poll(() => calls).toEqual([[1, 3], [2, 4]]);
    const opening = (await s.journal.readVerifiedWork(DOC))!;
    await expect.poll(() => s.journal.readRestoreIntents(DOC, opening)).toEqual([]);
    expect(s.net.calls).toHaveLength(4);
  });

  it("never sends a durable restore label when its signed receipt names the wrong segment", async () => {
    const calls: number[][] = [];
    const net = server(0, (body, accept) => accept(body), (body, accept) => accept(body),
      (body, accept) => accept(body, { segmentHash: "a".repeat(64) }));
    const s = await setup(net, 20, async (from, revision) => { calls.push([from, revision]); return "recorded" as const; });
    s.type("Prva verzija"); await s.flush(); await s.evidence.settled();
    s.type(" novije"); await s.flush(); await s.evidence.settled();
    const result = await s.isolated.run(async (context) => context.apply(s.replace("Prva verzija")), { restoreFromRevision: 1 });
    expect(result.kind).not.toBe("confirmed");
    expect(calls).toEqual([]);
    const opening = (await s.journal.readVerifiedWork(DOC))!;
    expect(await s.journal.readRestoreIntents(DOC, opening)).toMatchObject([{ fromRevision: 1, confirmedRevision: null }]);
  });
});
