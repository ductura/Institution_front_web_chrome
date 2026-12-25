// @vitest-environment node
// IP-5a: the attacks of the plan (Ductus#2083, c.8052663762 and c.8053804397) on the journal itself. Invented text and ids only.
import { afterEach, describe, expect, it } from "vitest";

import { canonicalizeJcs, type JcsJsonValue } from "../document/forensics/jcs";
import { DOC, UTC, deps as idb, journalKit, raw } from "../sync/runner/evidence-test-kit";
import { AtomicDexieJournal } from "./atomic-dexie-journal";
import { openTab, WorkServer, type Tab } from "./unsent-test-kit";

const kit = journalKit("b");
const open: Tab[] = [];
afterEach(async () => { for (const tab of open.splice(0)) tab.crash(); await kit.cleanup(); });
const tab = async (...args: Parameters<typeof openTab>) => { const made = await openTab(...args); open.push(made); return made; };
const legacy = async (journal: AtomicDexieJournal) => ({ meta: await raw(journal).table("meta").get(DOC), snapshot: await raw(journal).table("snapshots").get(DOC) });
const rows = (journal: AtomicDexieJournal) => raw(journal).table("unsentChanges").count();
const scope = (journal: AtomicDexieJournal) => raw(journal).name.slice(-64);
const peek = (journal: AtomicDexieJournal) => AtomicDexieJournal.peekLogoutHold(scope(journal), idb);
const hold = (journal: AtomicDexieJournal) => AtomicDexieJournal.peekDocumentHold(scope(journal), DOC, idb);

describe("the order of writing", () => {
  it("1, 2, 3: a tab closed before or after any write, or around the server's answer, loses nothing and doubles nothing", async () => {
    for (const version of [4, 5] as const) {
      // Every write of the flow is cut once right before it and once right after it, until the flow ends uncut.
      for (let cut = 0, done = false; !done; cut++) {
        const server = new WorkServer(version);
        const [journal, others] = [kit.open(), new AtomicDexieJournal(`${version}${cut.toString(16)}`.padStart(64, "e"), idb)];
        let writes = 0;
        const write = async (go: () => Promise<unknown>) => {
          const at = (writes += 1);
          if (at === (cut >> 1) + 1 && cut % 2 === 0) throw new Error("cut");
          const out = await go();
          if (at === (cut >> 1) + 1) throw new Error("cut");
          return out;
        };
        const [first, ivo] = [await tab(server, journal, { write }), await tab(server, others)];
        const typed: string[] = [];
        const flow = [
          async () => { first.type("ana1 "); typed.push("ana1 "); await first.keep(); },
          async () => { first.type("ana2 ", 6); typed.push("ana2 "); await first.keep(); },
          () => first.send(),
          async () => { first.type("ana3 "); typed.push("ana3 "); await first.keep(); },
          () => first.send(true),
          async () => { ivo.type("ivo1 ", ivo.editor.state.doc.content.size - 1); await ivo.settle(); },
          async () => { first.type("ana4 "); typed.push("ana4 "); await first.keep(); },
          () => first.settle(),
        ];
        done = true;
        for (const step of flow) {
          try { await step(); } catch (error) {
            if ((error as Error).message !== "cut") throw error;
            done = false;
            break;
          }
        }
        const kept = first.text();
        first.crash();
        const next = await tab(server, journal);
        // What was cut before it was ever kept was never said to be kept: only the one change on its way may miss.
        for (const text of typed.slice(0, -1)) expect(next.text().split(text).length, `${cut} ${text}`).toBe(2);
        if (done) expect(next.text()).toBe(kept);
        await next.settle();
        await ivo.settle();
        expect(next.canonical()).toBe(ivo.canonical());
        for (const text of typed.slice(0, -1)) expect(await server.times(text), `${cut} ${text}`).toBe(1);
        expect(await journal.readReturned(DOC)).toEqual([]);
        expect([await rows(journal), await hold(journal), (await peek(journal)).kept]).toEqual([0, false, false]);
        next.crash();
        ivo.crash();
        await raw(journal).delete();
        await raw(others).delete();
      }
    }
  }, 120_000);

  it("14: a refused write keeps the text on the sheet and says so, and the next one holds all of it", async () => {
    const journal = kit.open();
    let full = true;
    const ana = await tab(new WorkServer(), journal, { write: (go) => (full ? Promise.reject(new DOMException("full", "QuotaExceededError")) : go()) });
    ana.type("prvo ");
    expect(await ana.keeper.save()).toBe(false);
    expect(ana.keeper.failed).toMatchObject({ name: "QuotaExceededError" });
    ana.type("drugo ", 6);
    expect([ana.text(), await rows(journal)]).toEqual(["prvo drugo ", 0]);
    full = false;
    expect(await ana.keeper.save()).toBe(true);
    expect([ana.keeper.failed, await rows(journal)]).toEqual([null, 2]);
  });

  it("condition 4: what is typed while a write is under way is never kept against the base that write replaces", async () => {
    const server = new WorkServer();
    const [journal, others] = [kit.open(), new AtomicDexieJournal("e".repeat(64), idb)];
    const [ana, ivo] = [await tab(server, journal), await tab(server, others)];
    ana.type("Ana ");
    await ana.keep();
    ivo.type("Ivo ");
    await ivo.settle();
    await ana.unsent.receive(server.stored);
    const saving = ana.keeper.save();
    await Promise.resolve();
    await Promise.resolve();
    ana.type("usred ", ana.editor.state.doc.content.size - 1);
    await saving;
    ana.crash();
    // The tab closed right then: a row of the new base, or none at all, never one that stands on the old.
    const between = await tab(server, journal);
    expect(between.opened.since).toBe("same");
    expect(between.text()).toMatch(/^(Ana Ivo |Ivo Ana )(usred )?$/);
    await between.settle();
    await raw(others).delete();
  });
});

describe("the record an older app reads", () => {
  it("is covered in the same write as the first unsent change, follows the sheet, and is free again with the last", async () => {
    const journal = kit.open();
    const server = new WorkServer();
    const ana = await tab(server, journal);
    ana.type("prvo ");
    await ana.keep();
    const covered = await legacy(journal);
    expect(covered.meta).toMatchObject({ state: "LOCAL_DURABLE", evidenceStopped: "gap", localSeq: 1 });
    expect(JSON.stringify(covered.snapshot.document)).toContain("prvo ");
    // Within a second only the change's own row is written; after it, the text too.
    ana.clock.now += 400;
    ana.type("drugo ", 6);
    await ana.keep();
    expect((await legacy(journal)).meta.localSeq).toBe(1);
    ana.clock.now += 700;
    ana.type("treće ", 12);
    await ana.keep();
    expect(JSON.stringify((await legacy(journal)).snapshot.document)).toContain("prvo drugo treće ");
    await ana.settle();
    const free = await legacy(journal);
    expect(free.meta).toMatchObject({ state: "SYNCED", evidenceHead: { segmentHash: server.stored.at(-1)!.hash } });
    expect(free.meta).not.toHaveProperty("evidenceStopped");
    expect(canonicalizeJcs(free.snapshot.document as JcsJsonValue)).toBe(ana.canonical());
    expect([await hold(journal), (await peek(journal)).kept]).toEqual([false, false]);
  });

  it("8, 9: a record that owes nothing opens; one with a segment to send, or whose evidence had stopped, keeps today's way out", async () => {
    const journal = kit.open();
    const server = new WorkServer();
    (await tab(server, journal)).crash();
    await raw(journal).table("pending").put({ documentId: DOC, localSeq: 1, queuedAt: UTC, tx: { kind: "EVIDENCE_SEGMENT", clientTransactionId: "seg" } });
    await expect(journal.openUnsent(DOC, UTC)).rejects.toMatchObject({ code: "queue_not_empty" });
    await raw(journal).table("pending").clear();
    await raw(journal).table("meta").update(DOC, { evidenceStopped: "too_large" });
    await expect(journal.openUnsent(DOC, UTC)).rejects.toMatchObject({ code: "evidence_stopped" });
    expect((await legacy(journal)).meta.evidenceStopped).toBe("too_large");
  });
});

/** Ana's paragraph is deleted by Ivo while she types in it: her text is returned. */
async function returned() {
  const server = new WorkServer();
  const [journal, others] = [kit.open(), new AtomicDexieJournal("e".repeat(64), idb)];
  const [ana, ivo] = [await tab(server, journal), await tab(server, others)];
  ivo.edit((tr) => tr.insertText("Prvi", 1).split(5).insertText("Drugi", 7));
  await ivo.settle();
  await ana.settle();
  ana.type("nestaje ", 7);
  await ana.keep();
  ivo.edit((tr) => tr.delete(6, tr.doc.content.size));
  await ivo.settle();
  await ana.pull();
  ivo.crash();
  await raw(others).delete();
  return { server, journal, ana };
}

describe("returned text", () => {
  it("18: outlives the tab, holds the sign-out and the submission, and is gone only when the author lets it go", async () => {
    const { server, journal, ana } = await returned();
    ana.crash();
    const next = await tab(server, journal);
    const [copy, ...more] = await journal.readReturned(DOC);
    expect([copy!.returned.map(({ text }) => text), more, next.unsent.waiting]).toEqual([["nestaje "], [], false]);
    // The older app shows it as a copy it knows.
    expect((await journal.readSalvage(DOC, (await server.opening()).work)).map(({ document }) => JSON.stringify(document))).toEqual([expect.stringContaining("nestaje ")]);
    expect([await hold(journal), (await peek(journal)).kept]).toEqual([true, true]);
    await expect(journal.destroyForLogout()).rejects.toMatchObject({ code: "unsynced_work" });
    await journal.releaseSalvage(DOC, copy!.id);
    expect((await legacy(journal)).meta).toMatchObject({ state: "SYNCED" });
    expect([await hold(journal), (await peek(journal)).kept]).toEqual([false, false]);
    await journal.destroyForLogout();
  });
});

describe("11, 12: sign-out, submission and the works on this device", () => {
  it.each(["change", "shipment"] as const)("an unsent %s holds each of the three", async (kind) => {
    const journal = kit.open();
    const ana = await tab(new WorkServer(), journal);
    ana.type("neposlano ");
    if (kind === "shipment") await ana.unsent.next();
    await ana.keep();
    // Each check by itself, whatever the old record says.
    await raw(journal).table("meta").update(DOC, { state: "SYNCED", evidenceStopped: undefined });
    expect(await peek(journal)).toEqual({ pending: 1, copies: 0, kept: true });
    expect(await hold(journal)).toBe(true);
    await expect(journal.destroyForLogout()).rejects.toMatchObject({ code: "unsynced_work" });
    await raw(journal).table("snapshots").clear();
    expect(await AtomicDexieJournal.peekDocumentIds(scope(journal), idb)).toEqual([DOC]);
  });

  it("a row nobody can read is unknown at sign-out, never nothing", async () => {
    const journal = kit.open();
    const ana = await tab(new WorkServer(), journal);
    await ana.settle();
    await raw(journal).table("unsentChanges").put({ documentId: DOC, index: 0, change: "?" });
    await expect(peek(journal)).rejects.toMatchObject({ code: "incomplete_store" });
    await expect(journal.destroyForLogout()).rejects.toMatchObject({ code: "unsynced_work" });
  });

  it("the author's click after a submission clears this work's rows and no other's", async () => {
    const journal = kit.open();
    const ana = await tab(new WorkServer(), journal);
    ana.type("neposlano ");
    await ana.keep();
    const other = { ...(await raw(journal).table("unsentChanges").toCollection().first()), documentId: "drugi" };
    await raw(journal).table("unsentChanges").put(other);
    await journal.discardAfterSubmission(DOC);
    expect(await raw(journal).table("unsentChanges").toArray()).toEqual([other]);
    for (const name of ["unsentWorks", "unsentBases", "unsentShipments"]) expect(await raw(journal).table(name).count()).toBe(0);
  });
});

describe("15, 25: damage", () => {
  const written = async () => {
    const server = new WorkServer();
    const journal = kit.open();
    const ana = await tab(server, journal);
    for (const [i, text] of ["prvo ", "drugo ", "treće "].entries()) ana.type(text, 1 + ["", "prvo ", "prvo drugo "][i]!.length);
    await ana.keep(true);
    ana.crash();
    return { server, journal };
  };

  it.each([
    ["a hole in the order", (journal: AtomicDexieJournal) => raw(journal).table("unsentChanges").delete([DOC, 1])],
    ["a row that cannot be read", (journal: AtomicDexieJournal) => raw(journal).table("unsentChanges").put({ documentId: DOC, index: 1, change: { steps: 3 } })],
  ])("%s: what stands before it goes on, the words after it are returned", async (_name, spoil) => {
    const { server, journal } = await written();
    await spoil(journal);
    const next = await tab(server, journal);
    expect(next.text()).toBe("prvo ");
    await next.settle();
    expect((await journal.readReturned(DOC)).flatMap((copy) => copy.returned.map(({ text }) => text))).toEqual(["treće "]);
    expect([await server.times("prvo "), await rows(journal)]).toEqual([1, 0]);
  });

  it("a confirmed document that is not the one that was kept is named, nothing goes out, and all words are given back at once", async () => {
    const { journal } = await written();
    await raw(journal).table("unsentBases").put({ documentId: DOC, document: new TextEncoder().encode("{}") });
    expect(await journal.openUnsent(DOC, UTC)).toMatchObject({ since: "damaged", base: null });
    expect(await rows(journal)).toBe(3);
    await journal.giveBackUnsent(DOC, UTC);
    expect((await journal.readReturned(DOC)).flatMap((copy) => copy.returned.map(({ text }) => text))).toEqual(["prvo ", "drugo ", "treće "]);
    expect([await rows(journal), (await legacy(journal)).meta.evidenceStopped]).toEqual([0, "gap"]);
  });
});

it("13: a tab that did not make the last write cannot write", async () => {
  const server = new WorkServer();
  const journal = kit.open();
  const old = await tab(server, journal);
  old.type("staro ");
  await old.keep();
  const next = await tab(server, journal);
  next.type("novo ");
  await next.keep();
  old.type("opet ");
  expect(await old.keeper.save()).toBe(false);
  expect(old.keeper.failed).toMatchObject({ code: "stale_local_sequence" });
  expect(await rows(journal)).toBe(2);
});

it("22: the work is written by one again: taking the server's version keeps every unsent word as a copy", async () => {
  const server = new WorkServer();
  const journal = kit.open();
  const ana = await tab(server, journal);
  ana.type("prvo ");
  await ana.keep();
  ana.type("drugo ", 6);
  await ana.keep();
  ana.crash();
  const { opened, work } = await server.opening();
  await expect(journal.startEvidence(DOC, opened, UTC, work)).rejects.toMatchObject({ code: "evidence_stopped" });
  await journal.adoptServerEvidence(DOC, opened, true, UTC, (await legacy(journal)).meta.localSeq, work);
  expect(await rows(journal)).toBe(0);
  expect((await journal.readReturned(DOC)).flatMap((copy) => copy.returned.map(({ text }) => text))).toEqual(["prvo ", "drugo "]);
  expect((await peek(journal)).kept).toBe(true);
});
