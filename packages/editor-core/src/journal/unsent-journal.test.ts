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

const NEW_TABLES = ["unsentWorks", "unsentBases", "unsentShipments", "unsentChanges"];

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
    // A refusal leaves not one new row: here they are taken away first, so nothing of the earlier opening hides one.
    for (const name of NEW_TABLES) await raw(journal).table(name).clear();
    await expect(journal.openUnsent(DOC, UTC)).rejects.toMatchObject({ code: "evidence_stopped" });
    for (const name of NEW_TABLES) expect(await raw(journal).table(name).count(), name).toBe(0);
    expect((await legacy(journal)).meta.evidenceStopped).toBe("too_large");
  });
});

it.each(["unsupported_step", "too_large"] as const)("a real stop (%s) that comes while the record is covered stays when the cover goes", async (stop) => {
  const journal = kit.open();
  const server = new WorkServer();
  const ana = await tab(server, journal);
  ana.type("neposlano ");
  await ana.keep();
  await raw(journal).table("meta").update(DOC, { evidenceStopped: stop });
  // Also through a later write that renews the cover.
  const { localSeq } = (await legacy(journal)).meta;
  ana.type("dalje ", 11);
  await ana.keep(true);
  expect((await legacy(journal)).meta).toMatchObject({ localSeq: localSeq + 1, evidenceStopped: stop });
  await ana.settle();
  expect([await server.times("neposlano dalje "), await rows(journal)]).toEqual([1, 0]);
  expect((await legacy(journal)).meta).toMatchObject({ state: "LOCAL_DURABLE", evidenceStopped: stop });
  expect(await hold(journal)).toBe(true);
  await expect(journal.openUnsent(DOC, UTC)).rejects.toMatchObject({ code: "evidence_stopped" });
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
    const server = new WorkServer();
    const ana = await tab(server, journal);
    ana.type("neposlano ");
    await ana.keep();
    // A copy from a previous client must survive the same cleanup that clears the new tables.
    const { meta, snapshot } = await legacy(journal);
    const document = snapshot.document;
    await raw(journal).table("salvage").add({
      documentId: DOC, document, localSeq: meta.localSeq - 1, decidedAt: UTC, keep: { document, revision: snapshot.revision },
    });
    expect((await AtomicDexieJournal.peekDocumentText(scope(journal), DOC, idb)).held).toBe(true);
    const other = { ...(await raw(journal).table("unsentChanges").toCollection().first()), documentId: "drugi" };
    await raw(journal).table("unsentChanges").put(other);
    await journal.discardAfterSubmission(DOC);
    expect(await raw(journal).table("unsentChanges").toArray()).toEqual([other]);
    expect(await journal.readSalvage(DOC, (await server.opening()).work)).toMatchObject([{ kept: true, unreceived: document }]);
    expect(await hold(journal)).toBe(false);
    for (const name of NEW_TABLES.slice(0, 3)) expect(await raw(journal).table(name).count()).toBe(0);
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

it("19: another member on the same computer has a journal of their own", async () => {
  const server = new WorkServer();
  const [mine, theirs] = [kit.open(), kit.open()];
  const ana = await tab(server, mine);
  ana.type("neposlano ");
  await ana.keep();
  const ivo = await tab(server, theirs);
  expect([ivo.text(), await rows(theirs), (await peek(theirs)).kept]).toEqual(["", 0, false]);
  await theirs.destroyForLogout();
  expect([await rows(mine), (await peek(mine)).kept]).toEqual([1, true]);
});

it("20: 1000 waiting changes on a work of 120 pages are written one by one, and the work opens with all of them", async () => {
  const server = new WorkServer();
  const journal = kit.open();
  const ana = await tab(server, journal);
  const words = "Probna rečenica o vrtu i vodi za ovaj pokus. ".repeat(13).trim();
  ana.edit((tr) => tr.insert(0, Array.from({ length: 360 }, () => tr.doc.type.schema.nodes.paragraph!.create(null, tr.doc.type.schema.text(words)))));
  await ana.settle();
  let worst = 0;
  const before = performance.now();
  for (let i = 0; i < 1_000; i++) {
    ana.type("a", 5 + i);
    const from = performance.now();
    await ana.keep();
    worst = Math.max(worst, performance.now() - from);
  }
  const each = (performance.now() - before) / 1_000;
  await ana.keep(true);
  ana.crash();
  const open = performance.now();
  const next = await tab(server, journal);
  const took = performance.now() - open;
  console.info(`1000 changes over the journal, 120 pages: one write ${each.toFixed(1)} ms (worst, with the text for an older app, ${worst.toFixed(0)} ms), the work opened in ${took.toFixed(0)} ms`);
  expect([next.text() === ana.text(), await rows(journal)]).toEqual([true, 1_000]);
  // Wide, so a busy CI does not fail it and a write that grows with what waits does.
  expect(each).toBeLessThan(60);
}, 120_000);

const random = (seed: number) => {
  let a = seed * 2654435761;
  return (below: number) => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) % below;
  };
};
const FLOWS = Number(process.env.COLLAB_TRIAL ?? 25);
const SEED = Number(process.env.COLLAB_SEED ?? 1);
const IMPORT = { importId: "11111111-0000-4000-8000-111111111111", importManifestSha256: "1".repeat(64) };

describe.each([4, 5] as const)("21: random on schema v%i", (version) => {
  it("tabs die at any write or answer: everyone holds one document, and what was kept is in the work once, returned, or taken away by its writer", async () => {
    const wrong: string[] = [];
    const sums = { typed: 0, cuts: 0, returned: 0 };
    for (let i = 0; i < FLOWS; i++) {
      const seed = SEED + i;
      const pick = random(seed);
      const server = new WorkServer(version);
      const cut = { in: -1 };
      const write = async (go: () => Promise<unknown>) => {
        const now = (cut.in -= 1);
        if (now === 0) throw new Error("cut");
        const out = await go();
        if (now === 1) { cut.in = -1; throw new Error("cut"); }
        return out;
      };
      const people = [];
      for (let n = 0; n < 2 + pick(2); n++) { const journal = kit.open(); people.push({ journal, tab: await tab(server, journal, { write }) }); }
      let letters = 0;
      /** Letters whose change was said to be kept, and those their writers took away again. */
      const kept = new Map<string, AtomicDexieJournal>();
      const gone = new Set<string>();
      try {
        for (let turn = 0; turn < 14; turn++) {
          const person = people[pick(people.length)]!;
          const fresh: string[] = [];
          const letter = () => { fresh.push(String.fromCodePoint(0xac00 + (letters += 1))); return fresh.at(-1)!; };
          const { tab: sheet } = person;
          const all = () => new Set(sheet.canonical().match(/[\uac00-\ud7a3]/gu) ?? []);
          cut.in = pick(3) === 0 ? 1 + pick(6) : -1;
          const before = all();
          try {
            for (let n = pick(3); n >= 0; n--) {
              const { doc, schema } = sheet.editor.state;
              const block = doc.child(pick(doc.childCount));
              let start = 0;
              doc.forEach((node, pos) => { if (node === block) start = pos; });
              const kind = pick(9);
              if (kind < 5 && block.isTextblock) sheet.type(letter(), start + 1 + pick(block.content.size + 1));
              else if (kind === 5 && block.isTextblock) sheet.edit((tr) => tr.split(start + 1 + pick(block.content.size + 1)));
              else if (kind === 6 && doc.childCount > 1) sheet.edit((tr) => tr.delete(start, start + block.nodeSize));
              else if (kind === 7) sheet.edit((tr) => tr.insert(start, schema.nodes.paragraph!.create(null, schema.text(letter() + letter()))), { source: "paste", alone: true, studioImport: IMPORT });
              else if (block.isTextblock) sheet.edit((tr) => tr.setNodeMarkup(start, schema.nodes.heading, { ...block.attrs, level: 1 }));
            }
            const after = all();
            for (const one of before) if (!after.has(one)) gone.add(one);
            await sheet.keep();
            for (const one of fresh) if (after.has(one)) kept.set(one, person.journal);
            if (pick(2) === 0) await sheet.send(pick(3) === 0);
            if (pick(2) === 0) await sheet.pull();
          } catch (error) {
            if ((error as Error).message !== "cut") throw error;
            sums.cuts += 1;
            sheet.crash();
            cut.in = -1;
            person.tab = await tab(server, person.journal, { write });
          }
        }
        cut.in = -1;
        for (let round = 0; round < 3; round++) for (const { tab: sheet } of people) await sheet.settle();
        if (new Set(people.map(({ tab: sheet }) => sheet.canonical())).size !== 1) throw new Error("not one text");
        const { opened } = await server.opening();
        if (new TextDecoder().decode(opened.document) !== people[0]!.tab.canonical()) throw new Error("the record ends in another text");
        const recorded = JSON.stringify(server.segments.map(({ events }) => events));
        for (const { journal } of people) if ((await rows(journal)) > 0) throw new Error("a row is left");
        for (const [one, journal] of kept) {
          const back = (await journal.readReturned(DOC)).flatMap((copy) => copy.returned).filter(({ text }) => text.includes(one)).length;
          sums.returned += back;
          if (back > 1) throw new Error(`${one} is returned ${back} times`);
          if (back === 0 && !recorded.includes(one) && !gone.has(one)) throw new Error(`${one} is gone`);
        }
        sums.typed += kept.size;
      } catch (error) {
        wrong.push(`${seed}: ${(error as Error).message}`);
      }
      for (const { tab: sheet } of people) sheet.crash();
      await kit.cleanup();
    }
    console.info(`v${version}: ${FLOWS} flows over the journal, ${wrong.length} wrong`, JSON.stringify(sums));
    expect(wrong).toEqual([]);
    expect(sums.cuts).toBeGreaterThan(0);
  }, 3_600_000);
});

it("a read that starts in the same moment as a write never tears it: all of it is kept, or none", async () => {
  // Dexie loses a transaction it follows by counting steps when another starts beside it. Found by random flows of the
  // session: the old record was covered and not one unsent row was written.
  for (let i = 0; i < 40; i++) {
    const journal = kit.open();
    const ana = await tab(new WorkServer(), journal);
    ana.type("neposlano ");
    const kept = ana.keep();
    for (let step = 0; step < i % 4; step++) await null;
    await Promise.all([kept, journal.readReturned(DOC)]);
    expect([await rows(journal), (await peek(journal)).kept]).toEqual([1, true]);
    // The next write stands on the one before.
    ana.type("još ");
    await Promise.all([ana.keep(), journal.readReturned(DOC)]);
    expect(await rows(journal)).toBeGreaterThan(0);
    ana.crash();
  }
});
