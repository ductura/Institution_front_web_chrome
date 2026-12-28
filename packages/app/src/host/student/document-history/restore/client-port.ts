// Restoring writes a new isolated revision through the editor's ordinary evidence path. Only its
// verified receipt permits the separate, exact-revision restore label through work.restore.post.
import {
  readTimeMachineVersion, readTimeMachineVersions,
} from "../../../../../../../src/client/time-machine.ts";
import { createApi } from "../../../../../../../src/client/api.ts";
import { postRevisionRestore } from "../../../../../../../src/client/revision-restore.ts";
import { createOriginSegmentsPort, type OriginSegment } from "../../../../../../../src/client/origin-segments.ts";
import { validateDocumentV4, validateDocumentV5, validateVersionedDocument } from "@/domain/document";
import type { SheetDocument } from "@/components/editor/evidence-session";
import type { IsolatedEditResult } from "@/components/editor/isolated-edit";
import { canonicalizeJcs } from "@/domain/forensics/jcs";
import { storableDocument, storableDocumentV3, storableDocumentV4 } from "@/editor";
import type { RestorePort } from "./model";

type Call = ReturnType<typeof createApi>;

export type RestoreApplication =
  | { kind: "applied"; current(): boolean }
  | { kind: "stale"; currentRevision: number }
  | { kind: "unavailable" | "unchanged" };

/** What the port needs of the open editor; the page builds it from LocalDocument (restore-editor.ts). */
export type RestoreEditor = {
  /** The work held by this editor, never a work supplied by a history route alone. */
  documentId(): string;
  /** The session of this tab has ended (D-118). */
  signedOut(): boolean;
  /** The sheet takes text now: loaded, held by this tab, not submitted, not in a sticky state. */
  writable(): boolean;
  /** The sheet may hold text the server has not confirmed, read at the moment of the call (DAN-314). */
  unconfirmed(): boolean;
  /** Changes the editor has reported in this tab; a change typed and confirmed during the reads moves it. */
  edits(): number;
  /**
   * One isolated edit, with the receipt bound to this exact operation even if later typing follows. `origins`: the
   * ranges of origin the server keeps for `fromRevision`, which the restored text takes (ORIG-VRACANJE-WEB).
   */
  isolate(document: SheetDocument, baseRevision: number, edits: number, fromRevision: number,
    origins: readonly OriginSegment[]): Promise<IsolatedEditResult<RestoreApplication>>;
};

const head = (versions: readonly { revision: number }[]): number => versions.reduce((max, v) => Math.max(max, v.revision), 0);

/** The stored text of a version as the editor's canonical document, or null when it is not one. */
export function restorableDocument(text: string): SheetDocument | null {
  let parsed: unknown;
  try { parsed = JSON.parse(text); } catch { return null; }
  const version = parsed !== null && typeof parsed === "object" && "schemaVersion" in parsed ? parsed.schemaVersion : null;
  const checked = version === 5 ? validateDocumentV5(parsed) : version === 4 ? validateDocumentV4(parsed) : validateVersionedDocument(parsed);
  if (!checked.ok || checked.doc.schemaVersion === 2) return null;
  const document = checked.doc;
  // The committed version must enter unchanged; never repair or upgrade text before its hash is matched.
  const stored = document.schemaVersion === 4 || document.schemaVersion === 5 ? storableDocumentV4(document)
    : document.schemaVersion === 3 ? storableDocumentV3(document) : storableDocument(document);
  return stored === document ? document : null;
}

export function clientRestorePort(editor: RestoreEditor, call: Call = createApi()): RestorePort {
  let running = false;
  const restore: RestorePort["restore"] = async (documentId, fromRevision, baseRevision) => {
    if (editor.signedOut()) return { kind: "signedOut" };
    if (editor.documentId() !== documentId) return { kind: "unavailable" };
    // Text typed and not yet confirmed is newer than any listed version: never overwritten.
    if (editor.unconfirmed()) return { kind: "stale", currentRevision: baseRevision };
    const edits = editor.edits();
    const listed = await readTimeMachineVersions(documentId, call);
    if (listed.kind !== "ready") return { kind: listed.kind };
    const current = head(listed.versions);
    if (current !== baseRevision) return { kind: "stale", currentRevision: current };
    const read = await readTimeMachineVersion(documentId, fromRevision, call);
    if (read.kind === "signedOut") return { kind: "signedOut" };
    if (read.kind !== "ready") return { kind: "unavailable" };
    const document = restorableDocument(read.document);
    if (document === null) return { kind: "unavailable" };
    // ORIG-VRACANJE-WEB: the version comes back with its ranges of origin. Without an answer about them nothing is
    // restored, as restored text without its kinds would lose the marks it had (null revision: none were kept).
    const origins = await createOriginSegmentsPort(call).stored(documentId, fromRevision);
    if (origins.kind !== "ready" || (origins.revision !== null && origins.revision !== fromRevision)) return { kind: "unavailable" };
    // Everything may have changed during the three reads, a change typed and already confirmed included.
    if (editor.signedOut()) return { kind: "signedOut" };
    if (editor.unconfirmed() || editor.edits() !== edits) return { kind: "stale", currentRevision: baseRevision };
    if (editor.documentId() !== documentId || !editor.writable()) return { kind: "unavailable" };
    const saved = await editor.isolate(document, baseRevision, edits, fromRevision, origins.revision === null ? [] : origins.segments);
    if (saved.kind === "signedOut") return { kind: "signedOut" };
    if ("applied" in saved) {
      // The command already changed the sheet: never tell the student that nothing was changed.
      return saved.applied ? { kind: "pending" } : { kind: "unavailable" };
    }
    if (saved.value.kind !== "applied") return saved.value;
    if (saved.kind === "unchanged") return { kind: "unavailable" };
    const target = saved.kind === "confirmed" ? saved.after : saved.target;
    if (target.revision !== baseRevision + 1 || target.segmentHash === null ||
        canonicalizeJcs(target.document) !== canonicalizeJcs(document)) return { kind: "pending" };
    const sameOperation = saved.value.current;
    let verified = saved.kind === "confirmed";
    let recorded = false;
    let refused = false;
    const finish = async (): Promise<"confirmed" | "signedOut" | "waiting" | "refused"> => {
      if (editor.signedOut()) return "signedOut";
      if (!sameOperation()) return "waiting";
      if (recorded) return "confirmed";
      if (refused) return "refused";
      if (!verified && saved.kind === "pending") {
        const answer = await saved.receipt();
        if (answer !== "confirmed") return answer;
        verified = true;
      }
      if (editor.signedOut()) return "signedOut";
      if (!sameOperation()) return "waiting";
      // The browser's journal retries this exact annotation after a reload as well. Ports without
      // the durable operation retain the direct adapter for the same verified target.
      if (saved.recordRestore) {
        const answer = await saved.recordRestore();
        if (editor.signedOut()) return "signedOut";
        if (!sameOperation()) return "waiting";
        recorded = answer === "confirmed";
        refused = answer === "refused";
        return answer;
      }
      const label = await postRevisionRestore(documentId, fromRevision, target.revision, call);
      if (editor.signedOut() || label.kind === "signedOut") return "signedOut";
      if (!sameOperation()) return "waiting";
      recorded = label.kind === "recorded";
      // No matching revision, no such work or an input it never takes: asking again gets the same answer.
      refused = label.kind === "notMatched" || label.kind === "rejected";
      return recorded ? "confirmed" : refused ? "refused" : "waiting";
    };
    let retryMs = 1_000;
    let inFlight: Promise<"confirmed" | "signedOut" | "waiting" | "refused"> | null = null;
    // A pending operation keeps its own target. Backoff also prevents a failed annotation endpoint
    // from turning RestoreHost's waiting loop into a tight request loop.
    const receipt = () => inFlight ??= (async () => {
      try {
        if (!recorded && !refused) await new Promise<void>((resolve) => setTimeout(resolve, retryMs));
        retryMs = Math.min(retryMs * 2, 30_000);
        return await finish();
      } finally { inFlight = null; }
    })();
    if (!verified) return { kind: "pending", receipt };
    const answer = await finish();
    return answer === "confirmed" ? { kind: "saved" } : answer === "signedOut" ? { kind: "signedOut" } : { kind: "pending", receipt };
  };
  return {
    // One restore at a time: a second click while the first runs changes nothing.
    async restore(documentId, fromRevision, baseRevision) {
      if (running) return { kind: "unavailable" };
      running = true;
      try {
        return await restore(documentId, fromRevision, baseRevision);
      } finally {
        running = false;
      }
    },
  };
}
