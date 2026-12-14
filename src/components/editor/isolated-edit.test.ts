// @vitest-environment node
import { Editor } from "@tiptap/core";
import { Plugin } from "@tiptap/pm/state";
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
import { EvidenceSession } from "./evidence-session";
import { createIsolatedEdit } from "./isolated-edit";
import { sheetCandidate } from "./LocalDocument";
import { appChange } from "./origin/origin-tracker";

const { open: openJournal, cleanup } = journalKit("8");
const sessions: EvidenceSession[] = [];
const editors: Editor[] = [];
afterEach(async () => {
  sessions.splice(0).forEach((session) => session.close());
  editors.splice(0).forEach((editor) => editor.destroy());
  vi.restoreAllMocks();
  await cleanup();
});

async function setup(net = server(0), withinMs = 1000, recordRestore?: (from: number, revision: number) => Promise<boolean>) {
  const journal = openJournal();
  const work: OpenedWork = {
    documentId: DOC, evidenceProfileId: PROFILE, currentRevision: 0, documentHash: REVISION_ZERO_V4_SHA256,
    headSegmentHash: null, lastSequenceTo: 0, document: new TextEncoder().encode(REVISION_ZERO_V4_JCS),
    evidenceDomainId: DOMAIN, receiptKeys: [trusted.key], submitted: false, schemaVersion: 4, revisionZeroHash: REVISION_ZERO_V4_SHA256,
  };
  let active = true;
  let held = false;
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
    read: () => ({ editor, evidence, publisher, current: () => active && !held && !editor.isDestroyed,
      canResumeEditing: () => active && !editor.isDestroyed, signedOut: () => !active }),
    flush,
    project: (tr) => sheetCandidate({ state: { doc: tr.doc }, getJSON: () => tr.doc.toJSON() }, 4)?.doc ?? null,
    withinMs, pollMs: 1,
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
    hold: (value: boolean) => { held = value; },
    network: (value: boolean) => { online = value; if (online) onOnline(); },
    publisher: (value: LivePublisher) => { publisher = value; },
  };
}

const segment = (body: { segments: string[] }) => JSON.parse(Buffer.from(body.segments[0]!, "base64").toString("utf8"));

describe("isolated special edits through real v4 evidence and signed receipts", () => {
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
    const s = await setup(server(0), 1000, async () => false);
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
    const s = await setup(server(0), 1000, async (from, revision) => { labels.push([from, revision]); return true; });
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
    const s = await setup(server(0), 1000, async (from, revision) => { calls.push([from, revision]); return false; });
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
      recordRestore: async (from, revision) => { calls.push([from, revision]); return true; },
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

  it("drains a second verified restore arriving while the first annotation is in flight without another UI trigger", async () => {
    const calls: number[][] = [];
    let releaseFirst!: () => void;
    const first = new Promise<void>((resolve) => { releaseFirst = resolve; });
    const s = await setup(server(0), 1000, async (from, revision) => {
      calls.push([from, revision]);
      if (revision === 3) await first;
      return true;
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
    const s = await setup(net, 20, async (from, revision) => { calls.push([from, revision]); return true; });
    s.type("Prva verzija"); await s.flush(); await s.evidence.settled();
    s.type(" novije"); await s.flush(); await s.evidence.settled();
    const result = await s.isolated.run(async (context) => context.apply(s.replace("Prva verzija")), { restoreFromRevision: 1 });
    expect(result.kind).not.toBe("confirmed");
    expect(calls).toEqual([]);
    const opening = (await s.journal.readVerifiedWork(DOC))!;
    expect(await s.journal.readRestoreIntents(DOC, opening)).toMatchObject([{ fromRevision: 1, confirmedRevision: null }]);
  });
});
