import type { OpenedWork } from "../../../../../../src/client/evidence-ingest.ts";
import { postTimeMachineCheckpoint } from "../../../../../../src/client/time-machine.ts";
import type { AtomicDexieJournal } from "../../../../../editor-core/src/journal/atomic-dexie-journal.ts";
import { sheetOf, verifySheetWorkOpening } from "../../../../../editor-core/src/serverSync/work-opening.ts";
import { sheetDocumentsEqual, validateSheetDocument, type SheetDocument } from "../../../../../editor-core/src/sheet/index.ts";
import { sheetImportHr as t } from "./messages.hr";

type Contents = Awaited<ReturnType<AtomicDexieJournal["readEvidence"]>>;

// R-139. A label belongs to the confirmed sheet, never to the first pending row or another tab's later save.
export async function sheetImportPoint(id: string, before: SheetDocument, rows: Contents,
  open: () => Promise<OpenedWork | null>, current: () => boolean, save = postTimeMachineCheckpoint): Promise<boolean> {
  const { meta, snapshot, pending } = rows;
  if (!current() || !snapshot || !meta?.evidenceHead || pending.length || meta.awaitingReceipt || meta.evidenceStopped ||
    meta.refusedLocalSeq !== undefined || meta.documentId !== id || snapshot.documentId !== id ||
    !(meta.state === "SYNCED" || (meta.localSeq === 0 && meta.state === "LOCAL_DURABLE"))) return false;
  const local = validateSheetDocument(snapshot.document);
  if (!local.ok || !sheetDocumentsEqual(local.value, before)) return false;
  const revision = snapshot.revision;
  const head = meta.evidenceHead;
  const matches = async () => {
    const remote = await open();
    if (!remote || remote.submitted || remote.documentKind === "slides" || remote.currentRevision !== revision ||
      remote.evidenceProfileId !== meta.evidenceProfileId || remote.headSegmentHash !== head.segmentHash ||
      remote.lastSequenceTo !== head.lastSequenceTo) return false;
    const verified = await verifySheetWorkOpening(id, remote);
    const sheet = verified && sheetOf(verified);
    return !!sheet && sheetDocumentsEqual(sheet, before) && current();
  };
  if (!await matches()) return false;
  // The verifier accepts revision zero only for the canonical empty sheet. There is no revision to name yet.
  if (revision === 0) return true;
  const point = await save(id, t.point, undefined, revision);
  if ((point.kind !== "saved" && point.kind !== "alreadySaved") || point.revision !== revision || !current()) return false;
  // The work can be submitted or edited while the checkpoint response is in flight.
  return matches();
}
