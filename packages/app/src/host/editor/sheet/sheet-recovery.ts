// OS-3: the journal is the authority for a refusal, never the retry policy of a runner.
import type { OpenedWork } from "../../../../../../src/client/evidence-ingest.ts";
import type { JcsJsonValue } from "../../../../../editor-core/src/document/forensics/jcs.ts";
import { replayEvidenceSegmentsV2 } from "../../../../../editor-core/src/document/forensics/evidence-replay-v2.ts";
import type { AtomicDexieJournal } from "../../../../../editor-core/src/journal/atomic-dexie-journal.ts";
import { createSheetReplayer, SheetRecorder } from "../../../../../editor-core/src/serverSync/sheet-sync.ts";
import { sheetOf, verifySheetWorkOpening, type VerifiedWorkOpening } from "../../../../../editor-core/src/serverSync/work-opening.ts";
import { canonicalSheetDocument, sheetDocumentsEqual, validateSheetDocument, type SheetDocument, type SheetStep } from "../../../../../editor-core/src/sheet/index.ts";

type Contents = Awaited<ReturnType<AtomicDexieJournal["readEvidence"]>>;
type Steps = (from: SheetDocument, to: SheetDocument) => Promise<SheetStep[] | null>;

export function undelivered({ meta, pending }: Contents): boolean {
  if (!meta || meta.awaitingReceipt || meta.state === "CONFLICT" || meta.state === "RECOVERY_REQUIRED") return false;
  return pending.length ? meta.refusedLocalSeq === pending[0]!.localSeq : meta.evidenceStopped !== undefined;
}

export type SheetOffer = {
  mine: SheetDocument; server: SheetDocument; localSeq: number;
  revision: number; head: string | null; sequence: number; profile: string; domain: string;
};

const now = () => new Date().toISOString();

/** Use the grid's own one-line steps. For a larger resize, shrink/grow one axis at a time,
 * clearing cells before shrinking. The last change restores all names, cells and formulas.
 * A change that does not fit one verified segment must never replace the queue. */
async function recovery(base: SheetDocument, mine: SheetDocument,
  opened: Pick<OpenedWork, "documentId" | "evidenceProfileId" | "lastSequenceTo" | "headSegmentHash">, stepsBetween: Steps) {
  if (base.sheets.length !== mine.sheets.length) return null;
  const recorder = new SheetRecorder(base);
  const at = Date.now();
  const advance = async (target: SheetDocument) => {
    const steps = await stepsBetween(recorder.document, target);
    if (!steps?.length) return false;
    await recorder.record({ steps, at, source: "unattributed" });
    recorder.close();
    return sheetDocumentsEqual(recorder.document, target);
  };
  for (const [i, target] of mine.sheets.entries()) {
    if (base.sheets[i]!.id !== target.id) return null;
    for (;;) {
      const current = recorder.document.sheets[i]!;
      const rows = target.rows - current.rows, columns = target.columns - current.columns;
      if (Math.abs(rows) + Math.abs(columns) <= 1) break;
      const axis = rows ? "rows" : "columns";
      const delta = Math.sign(rows || columns);
      const sheets = [...recorder.document.sheets];
      sheets[i] = { ...current, [axis]: current[axis] + delta, cells: delta < 0 ? {} : current.cells };
      if (!await advance({ ...recorder.document, sheets })) return null;
    }
  }
  if (!sheetDocumentsEqual(recorder.document, mine) && !await advance(mine)) return null;
  const built = await recorder.takeSegment({
    documentId: opened.documentId, sessionId: crypto.randomUUID(), segmentId: crypto.randomUUID(),
    evidenceProfileId: opened.evidenceProfileId, sequenceFrom: opened.lastSequenceTo + 1, predecessorSegmentHash: opened.headSegmentHash,
  });
  if (!built || recorder.pendingEvents || !recorder.intact) return null;
  const replay = await replayEvidenceSegmentsV2(base as unknown as JcsJsonValue, [built.segment], createSheetReplayer());
  return replay.ok && replay.documentSha256 === built.segment.finalDocumentHash &&
    replay.canonicalDocument === canonicalSheetDocument(mine) ? built : null;
}

export function sheetRecovery(journal: AtomicDexieJournal, work: VerifiedWorkOpening, stepsBetween: Steps,
  open: () => Promise<OpenedWork | null>, current: () => boolean) {
  const id = work.documentId;
  async function offer(mine: SheetDocument) {
    const opened = await open();
    if (!opened || opened.submitted || opened.documentKind === "slides" || !current()) return null;
    const fresh = await verifySheetWorkOpening(id, opened);
    const server = fresh && sheetOf(fresh);
    if (!server) return null;
    const contents = await journal.readEvidence(id, work);
    const { meta, snapshot } = contents;
    const local = validateSheetDocument(snapshot?.document);
    if (!meta?.evidenceHead || !snapshot || !undelivered(contents) || !local.ok || !sheetDocumentsEqual(local.value, mine) ||
        meta.evidenceProfileId !== opened.evidenceProfileId || opened.currentRevision < snapshot.revision ||
        opened.lastSequenceTo < meta.evidenceHead.lastSequenceTo || !current()) return null;
    return { mine, server, localSeq: meta.localSeq, revision: opened.currentRevision, head: opened.headSegmentHash,
      sequence: opened.lastSequenceTo, profile: opened.evidenceProfileId, domain: opened.evidenceDomainId };
  }
  async function decide(shown: SheetOffer, choice: "mine" | "server") {
    if (choice !== "mine" && choice !== "server") return false;
    const keep = choice === "mine" && !sheetDocumentsEqual(shown.server, shown.mine);
    if (keep && !await recovery(shown.server, shown.mine, {
      documentId: id, evidenceProfileId: shown.profile, lastSequenceTo: shown.sequence, headSegmentHash: shown.head,
    }, stepsBetween)) return false;
    // The full replay can take time. Read the work again only after that proof.
    const opened = await open();
    if (!opened || opened.submitted || opened.documentKind === "slides" || !current() ||
        opened.currentRevision !== shown.revision || opened.headSegmentHash !== shown.head ||
        opened.lastSequenceTo !== shown.sequence || opened.evidenceProfileId !== shown.profile || opened.evidenceDomainId !== shown.domain) return false;
    const fresh = await verifySheetWorkOpening(id, opened);
    const server = fresh && sheetOf(fresh);
    if (!fresh || !server || !sheetDocumentsEqual(server, shown.server)) return false;
    const rows = await journal.readEvidence(id, work);
    const local = validateSheetDocument(rows.snapshot?.document);
    if (!current() || !rows.snapshot || !undelivered(rows) || rows.meta?.localSeq !== shown.localSeq ||
        !local.ok || !sheetDocumentsEqual(local.value, shown.mine)) return false;
    await journal.adoptServerEvidence(id, opened, true, now(), shown.localSeq, fresh,
      keep ? { document: rows.snapshot.document } : undefined, "refused");
    return true;
  }
  // An interruption after adoption leaves the chosen copy in readKept. Never start a new chain over it.
  async function resume(contents: Contents, opened: OpenedWork | null) {
    const { meta, snapshot } = contents;
    const kept = meta && !contents.pending.length && await journal.readKept(id, work);
    if (!kept) return null;
    const mine = validateSheetDocument(kept.document);
    if (!mine.ok) throw new Error("invalid kept sheet");
    const base = sheetOf(work);
    if (!opened || !base || opened.submitted || !current() || !kept.stepsNotReceived || kept.revision !== snapshot?.revision) return mine.value;
    if (opened.currentRevision > kept.revision) {
      await journal.reopenConflict(id, opened.currentRevision, now(), work);
      return mine.value;
    }
    const local = validateSheetDocument(snapshot.document);
    if (opened.currentRevision !== kept.revision || opened.documentId !== id || opened.documentHash !== work.snapshotSha256 ||
        meta.evidenceHead?.segmentHash !== opened.headSegmentHash || meta.evidenceHead.lastSequenceTo !== opened.lastSequenceTo ||
        meta.evidenceProfileId !== opened.evidenceProfileId || !local.ok || !sheetDocumentsEqual(local.value, base)) return mine.value;
    const built = await recovery(base, mine.value, opened, stepsBetween);
    if (!built || !current()) return mine.value;
    const fresh = await open();
    if (!fresh || fresh.submitted || fresh.documentKind === "slides" || fresh.documentId !== id ||
        fresh.currentRevision !== kept.revision || fresh.documentHash !== work.snapshotSha256 ||
        fresh.headSegmentHash !== opened.headSegmentHash || fresh.lastSequenceTo !== opened.lastSequenceTo ||
        fresh.evidenceProfileId !== opened.evidenceProfileId || fresh.evidenceDomainId !== opened.evidenceDomainId ||
        !await verifySheetWorkOpening(id, fresh) || !current()) return mine.value;
    await journal.saveSegment(id, { ...built, stepsNotReceived: true, interruption: kept.interruption }, now(), meta.localSeq, work);
    return null;
  }
  return { offer, decide, resume };
}
