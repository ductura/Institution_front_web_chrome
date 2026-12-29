// WEB-V14-SHEET-PAGE: the bridge from the grid's whole documents to the steps of ductus-sheet-steps-v1.
import { afterEach, describe, expect, it, vi } from "vitest";

import { applySheetSteps, createSheetDocument, sheetRevisionZeroDocument, sheetSnapshotBytes, type SheetDocument } from "../../../../../editor-core/src/sheet/index.ts";
import { stepsBetween } from "./SheetPage";
import { sheetImportPoint } from "../sheet-import/import-point";
import type { OpenedWork } from "../../../../../../src/client/evidence-ingest.ts";
import { SheetSaver } from "../../../../../editor-core/src/journal/sheet-saver.ts";
import { verifySheetWorkOpening } from "../../../../../editor-core/src/serverSync/work-opening.ts";
import { createDrainRunner, type DrainJournal } from "../../../../../editor-core/src/sync/runner/drain-runner.ts";
import { createEvidenceTransport, evidenceVerifierFor } from "../../../../../editor-core/src/sync/runner/evidence-transport.ts";
import { DOC, DOMAIN, journalKit, json, PROFILE, server, sha256, trusted, UTC } from "../../../../../editor-core/src/sync/runner/evidence-test-kit.ts";
import { sheetRecovery, undelivered } from "./sheet-recovery";

const base = (): SheetDocument => ({
  ...createSheetDocument({ id: "s1", name: "List1" }),
  sheets: [{ id: "s1", name: "List1", rows: 4, columns: 3, cells: { A1: { value: 2 }, A2: { value: 3 }, A3: { value: null, formula: "=SUM(A1:A2)" } } }],
});
const edited = (f: (d: SheetDocument) => void) => { const d = structuredClone(base()); f(d); return d; };

describe("stepsBetween", () => {
  it("writes a changed, a new and a cleared cell as steps that replay to the new document", async () => {
    const after = edited((d) => { const c = d.sheets[0]!.cells; c.A1 = { value: 5 }; c.B1 = { value: "x" }; delete c.A2; });
    const steps = (await stepsBetween(base(), after))!;
    expect(steps.map((s) => s.type).sort()).toEqual(["cellClear", "cellSet", "cellSet"]);
    const replay = await applySheetSteps(base(), steps);
    expect(replay.ok && replay.doc).toEqual(after);
  });
  it("finds the row insert that moved cells, and a column removal", async () => {
    const inserted = edited((d) => {
      const s = d.sheets[0]!; s.rows = 5;
      s.cells = { A1: s.cells.A1!, A3: s.cells.A2!, A4: s.cells.A3! };
    });
    expect((await stepsBetween(base(), inserted))!.map((s) => s.type)).toEqual(["rowInsert"]);
    const narrower = edited((d) => { d.sheets[0]!.columns = 2; });
    expect((await stepsBetween(base(), narrower))!.map((s) => s.type)).toEqual(["columnRemove"]);
  });
  it("appends a row to a full sheet without hashing every candidate position", async () => {
    const full = structuredClone(base());
    full.sheets[0]!.rows = 100; full.sheets[0]!.columns = 10;
    for (let r = 1; r <= 100; r += 1) for (let c = 1; c <= 10; c += 1) full.sheets[0]!.cells[`${String.fromCharCode(64 + c)}${r}`] = { value: r * c };
    const after = structuredClone(full); after.sheets[0]!.rows = 101;
    const started = Date.now();
    expect((await stepsBetween(full, after))!).toEqual([{ type: "rowInsert", sheetId: "s1", row: 101 }]);
    expect(Date.now() - started).toBeLessThan(1500);
  });
  it("records a rename, and says nothing for an unchanged document", async () => {
    const renamed = edited((d) => { d.sheets[0]!.name = "Proračun"; });
    expect((await stepsBetween(base(), renamed))!.map((s) => s.type)).toEqual(["sheetRename"]);
    expect(await stepsBetween(base(), base())).toEqual([]);
  });
  it("refuses what the format cannot express (a new sheet, a jump of two rows) instead of guessing", async () => {
    const added = edited((d) => { d.sheets.push({ id: "s2", name: "List2", rows: 1, columns: 1, cells: {} }); });
    expect(await stepsBetween(base(), added)).toBeNull();
    expect(await stepsBetween(base(), edited((d) => { d.sheets[0]!.rows = 6; }))).toBeNull();
  });
});

// OS-3: the same saver, steps, journal and signed receipt checks the page uses. All data invented.
const kit = journalKit("b");
afterEach(kit.cleanup);
const zero = sheetRevisionZeroDocument();
const mine = sheetRevisionZeroDocument();
mine.sheets[0]!.cells.A1 = { value: 7 };
const invalid = () => json(422, { status: "invalid" });

async function setup() {
  const local = sheetSnapshotBytes(zero);
  const opened: OpenedWork = { documentId: DOC, document: local, documentHash: sha256(local), currentRevision: 0,
    evidenceProfileId: PROFILE, evidenceDomainId: DOMAIN, lastSequenceTo: 0, headSegmentHash: null, submitted: false, receiptKeys: [trusted.key] };
  let remote = opened;
  const work = (await verifySheetWorkOpening(DOC, opened))!;
  const journal = kit.open();
  await journal.startEvidence(DOC, opened, UTC, work);
  const saver = new SheetSaver(journal, DOC, work);
  expect((await saver.load()).kind).toBe("ready");
  const read = () => journal.readEvidence(DOC, work);
  const save = async (before = zero, document = mine) => {
    await saver.edit({ steps: (await stepsBetween(before, document))!, document });
    await saver.flush();
  };
  let clock = 0;
  const drain = (net: ReturnType<typeof server>, signed = true) => createDrainRunner({
    now: () => (clock += 60_000), jitter: () => 0.5,
    journal: { read, beginSend: journal.beginSend.bind(journal), recordAnswer: journal.recordAnswer.bind(journal) } as unknown as DrainJournal,
    transport: createEvidenceTransport(net.fetchImpl, undefined, work),
    verifyFor: evidenceVerifierFor({ ...opened, receiptKeys: signed ? [trusted.key] : [] }),
  });
  const recovery = sheetRecovery(journal, work, stepsBetween, async () => remote, () => true);
  return { journal, work, opened, read, save, drain, recovery, change: (next: OpenedWork) => { remote = next; } };
}

it("does not mistake an unverified receipt, a held retry or a stopped recorder behind that row for a refusal", async () => {
  const { read, drain, save, recovery, journal, work } = await setup();
  await save();
  const runner = drain(server(0), false);
  await runner.step(DOC);
  expect((await runner.step(DOC)).kind).toBe("needs_retry");
  expect(undelivered(await read())).toBe(false);
  await journal.saveUncovered(DOC, mine as never, "gap", UTC, 1, work);
  expect(await recovery.offer(mine)).toBeNull();
});

it("insists on the same local sequence, oldest refusal and fresh unsubmitted server head", async () => {
  const { save, read, drain, change, recovery, opened, journal, work } = await setup();
  await save();
  await drain(server(0, invalid)).step(DOC);
  const first = (await recovery.offer(mine))!;
  const other = structuredClone(mine);
  other.sheets[0]!.cells.B2 = { value: 9 };
  await save(mine, other);
  expect((await read()).meta).toMatchObject({ refusedLocalSeq: 1, localSeq: 2 });
  expect(await recovery.decide(first, "server")).toBe(false);
  const newer = { ...opened, currentRevision: 1, lastSequenceTo: 2, headSegmentHash: "a".repeat(64) };
  change(newer);
  const shown = (await recovery.offer(other))!;
  for (const patch of [{ submitted: true }, { lastSequenceTo: 3 }, { headSegmentHash: "b".repeat(64) }, { currentRevision: 2 }, { documentId: "other" }]) {
    change({ ...newer, ...patch });
    expect(await recovery.decide(shown, "server")).toBe(false);
  }
  change(newer);
  const rows = await read();
  expect(undelivered({ ...rows, meta: { ...rows.meta!, refusedLocalSeq: 2 } })).toBe(false);
  await journal.beginSend(DOC, rows.pending[0]!);
  expect(await recovery.decide(shown, "mine")).toBe(false);
  expect((await read()).pending).toHaveLength(2);
  expect(await journal.readSalvage(DOC, work)).toEqual([]);
});

it("adopts only the chosen server version and keeps the entire local copy", async () => {
  const { save, drain, read, recovery, journal, work } = await setup();
  await save();
  await drain(server(0, invalid)).step(DOC);
  expect(await recovery.decide((await recovery.offer(mine))!, "server")).toBe(true);
  expect((await read()).snapshot?.document).toEqual(zero);
  expect(await journal.readSalvage(DOC, work)).toMatchObject([{ cause: "REFUSED", document: mine }]);
  expect(await journal.readKept(DOC, work)).toBeNull();
});

it("resumes a stopped sheet after an interruption and verifies the entire resize, rename, formula and signed receipt", async () => {
  const { opened, read, drain, recovery, journal, work } = await setup();
  const complex = structuredClone(mine);
  const s = complex.sheets[0]!;
  s.rows += 2; s.columns++; s.name = "Troškovi"; s.cells.K102 = { value: null, formula: "=A1+1" };
  expect(await stepsBetween(zero, complex)).toBeNull();
  await journal.saveUncovered(DOC, complex as never, "gap", UTC, 0, work);
  expect(await recovery.decide((await recovery.offer(complex))!, "mine")).toBe(true);
  expect(await journal.readKept(DOC, work)).toMatchObject({ document: complex, stepsNotReceived: true });
  expect(await recovery.resume(await read(), { ...opened, submitted: true })).toEqual(complex);
  expect(await recovery.resume(await read(), opened)).toBeNull();
  expect((await read()).snapshot?.document).toEqual(complex);
  const net = server(0);
  expect(await drain(net).step(DOC)).toMatchObject({ kind: "sent", state: "SYNCED" });
  expect(net.calls[0]!.body).toMatchObject({ stepsNotReceived: true });
  expect(await journal.readKept(DOC, work)).toBeNull();
  expect(await journal.readSalvage(DOC, work)).toMatchObject([{ cause: "EVIDENCE_STOPPED", document: complex }]);
});

it("leaves an unrepresentable copy and its stopped state untouched", async () => {
  const { read, recovery, journal, work } = await setup();
  const other = structuredClone(mine);
  other.sheets[0]!.id = "new-sheet";
  await journal.saveUncovered(DOC, other as never, "gap", UTC, 0, work);
  const original = await read();
  expect(await recovery.decide((await recovery.offer(other))!, "mine")).toBe(false);
  expect(await read()).toEqual(original);
  expect(await journal.readSalvage(DOC, work)).toEqual([]);
});

it("rechecks submission after the replay proof, including on resumption", async () => {
  const { save, read, drain, opened, journal, work, recovery } = await setup();
  await save();
  await drain(server(0, invalid)).step(DOC);
  const original = await read();
  const shown = (await recovery.offer(mine))!;
  let submitted = false;
  const late = sheetRecovery(journal, work, async (from, to) => {
    submitted = true;
    return stepsBetween(from, to);
  }, async () => ({ ...opened, submitted }), () => true);
  expect(await late.decide(shown, "mine")).toBe(false);
  expect(submitted).toBe(true);
  expect(await read()).toEqual(original);
  expect(await recovery.decide(shown, "mine")).toBe(true);
  submitted = false;
  expect(await late.resume(await read(), opened)).toEqual(mine);
  expect((await read()).pending).toHaveLength(0);
  expect(await journal.readKept(DOC, work)).toMatchObject({ document: mine, stepsNotReceived: true });
  const changed = { ...opened, currentRevision: 1, headSegmentHash: "a".repeat(64), lastSequenceTo: 1 };
  expect(await recovery.resume(await read(), changed)).toEqual(mine);
  expect((await read()).meta).toMatchObject({ state: "CONFLICT", stepsNotReceived: true });
});

describe("R-139 sheet replacement", () => {
  it("allows only the verified blank opening without naming anything", async () => {
    const { read, opened } = await setup();
    const save = vi.fn();
    const rows = await read();
    expect(await sheetImportPoint(DOC, zero, rows, async () => opened, () => true, save)).toBe(true);
    expect(await sheetImportPoint(DOC, zero, rows, async () => ({ ...opened, submitted: true }), () => true, save)).toBe(false);
    expect(await sheetImportPoint(DOC, mine, rows, async () => opened, () => true, save)).toBe(false);
    expect(save).not.toHaveBeenCalled();
  });

  it("does not label a queued or refused sheet, then requires the exact signed revision", async () => {
    const { read, opened, save, drain } = await setup();
    const point = vi.fn().mockResolvedValue({ kind: "alreadySaved", revision: 1 });
    await save();
    expect(await sheetImportPoint(DOC, mine, await read(), async () => opened, () => true, point)).toBe(false);
    await drain(server(0, invalid)).step(DOC);
    expect(await sheetImportPoint(DOC, mine, await read(), async () => opened, () => true, point)).toBe(false);
    expect(point).not.toHaveBeenCalled();
    expect(await drain(server(0)).step(DOC)).toMatchObject({ kind: "sent", state: "SYNCED" });
    const rows = await read();
    const document = sheetSnapshotBytes(mine);
    const head = rows.meta!.evidenceHead!;
    const remote = { ...opened, currentRevision: 1, document, documentHash: sha256(document),
      headSegmentHash: head.segmentHash, lastSequenceTo: head.lastSequenceTo };
    const check = (open = async () => remote) => sheetImportPoint(DOC, mine, rows, open, () => true, point);
    expect(await check()).toBe(true);
    expect(point).toHaveBeenCalledExactlyOnceWith(DOC, "Prije uvoza tablice", undefined, 1);
    point.mockResolvedValueOnce({ kind: "unavailable" }).mockResolvedValueOnce({ kind: "saved", revision: 2 });
    expect(await check()).toBe(false);
    expect(await check()).toBe(false);
    for (const patch of [{ submitted: true }, { currentRevision: 2 }, { documentId: "other" },
      { headSegmentHash: "a".repeat(64) }, { documentHash: opened.documentHash, document: opened.document }]) {
      let count = 0;
      expect(await check(async () => count++ ? { ...remote, ...patch } : remote)).toBe(false);
    }
  });
});
