"use client";

// WEB-V14-SHEET-PAGE: the work page of a spreadsheet work, mounted by host/student/WorkEditorPage.tsx (one branch on the
// kind, see kind-port.ts). The document comes from the journal (SheetSaver over the verified opening), every change
// of the grid is turned into steps of ductus-sheet-steps-v1 and recorded, and the status bar claims only the state
// the session reached: SYNCED only after a drain step whose receipt the runner verified in this page session.
// A second tab, a missing sign-in, a sticky state and an unreadable kind each have their own card; none of them is
// shown as an empty sheet.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { SavedVersions } from "../../shared/revision-playback/SavedVersions";
import { createPortal } from "react-dom";
import { Button, Card, Dialog, DiffView } from "@ductura/ui";

import { browserTransport } from "../../../../../../src/client/api.ts";
import { openWork, type OpenedWork } from "../../../../../../src/client/evidence-ingest.ts";
import { guardedFetch, watchClosedBySubmission } from "../../../../../../src/client/evidence-session-deps.ts";
import { readOnline } from "../../../../../../src/client/online-status.ts";
import { browserMarkStore, hasEnded, SESSION_END_CHANNEL, type SessionMark } from "../../../../../../src/client/session-marks.ts";
import { messagesHr } from "../../../../../../src/lib/i18n/messages.hr";
import { OglEntry, OglInfoBox, OglScope, oglStyles } from "../../../../../../src/components/editor/ogl-dialog/parts";
import styles from "../../../../../../src/components/editor/UndeliveredDialog.module.css";
import EditorPage from "../../../../../../src/components/editor/EditorPage.tsx";
import { readJournalScope } from "../../../../../../src/components/editor/EditorPage.scope.ts";
import StatusBar, { type StatusSave } from "../../../../../../src/components/editor/StatusBar.tsx";
import { AtomicDexieJournal } from "../../../../../editor-core/src/journal/atomic-dexie-journal.ts";
import { SheetSaver } from "../../../../../editor-core/src/journal/sheet-saver.ts";
import { verifyWorkOpening, type VerifiedWorkOpening } from "../../../../../editor-core/src/serverSync/work-opening.ts";
import {
  applySheetSteps, canonicalSheetDocument, parseCellRef, sheetCellSha256, sheetCellsSha256, sheetTextSha256,
  type Sheet, type SheetCell, type SheetDocument, type SheetStep,
} from "../../../../../editor-core/src/sheet/index.ts";
import type { QueuedTransaction } from "../../../../../editor-core/src/sync/journal-types.ts";
import { createDrainRunner, type DrainJournal, type DrainRunner } from "../../../../../editor-core/src/sync/runner/drain-runner.ts";
import { createEvidenceTransport, evidenceVerifierFor } from "../../../../../editor-core/src/sync/runner/evidence-transport.ts";
import type { SyncState } from "../../../../../editor-core/src/sync/states.ts";
import { LoadAlert } from "../../states/States";
import { tabCommitProtocol } from "../evidence-protocol";
import SheetExport from "../sheet-export/SheetExport";
import { sheetImportPoint } from "../sheet-import/import-point";
import SheetImport from "../sheet-import/SheetImport";
import { sheetRecovery, undelivered, type SheetOffer } from "./sheet-recovery";
import { SheetGrid } from "./SheetGrid";
import { sheetPageHr as t } from "./messages.hr";

// ---------------------------------------------------------------- document → steps

const cellsOfLine = (sheet: Sheet, axis: "row" | "column", at: number): Record<string, SheetCell> => {
  const out: Record<string, SheetCell> = {};
  for (const [ref, cell] of Object.entries(sheet.cells)) {
    const p = parseCellRef(ref)!;
    if ((axis === "row" ? p.row : p.column) === at) out[ref] = cell;
  }
  return out;
};

const sameCell = (a: SheetCell, b: SheetCell) => a.formula === b.formula && Object.is(a.value, b.value);

/** How many cells differ once the line at `at` is inserted (grow) or removed in `from`, compared with `to`; no hashing. */
function shiftCost(from: Sheet, to: Sheet, axis: "row" | "column", at: number, grow: boolean): number {
  const moved = new Map<string, SheetCell>();
  for (const [ref, cell] of Object.entries(from.cells)) {
    const p = parseCellRef(ref)!;
    const c = axis === "row" ? p.row : p.column;
    if (!grow && c === at) continue;
    const n = grow ? (c >= at ? c + 1 : c) : (c > at ? c - 1 : c);
    moved.set(axis === "row" ? `${p.column}:${n}` : `${n}:${p.row}`, cell);
  }
  let cost = 0;
  const seen = new Set<string>();
  for (const [ref, cell] of Object.entries(to.cells)) {
    const p = parseCellRef(ref)!;
    const key = `${p.column}:${p.row}`;
    seen.add(key);
    const m = moved.get(key);
    if (m === undefined || !sameCell(m, cell)) cost += 1;
  }
  for (const key of moved.keys()) if (!seen.has(key)) cost += 1;
  return cost;
}

/** The cell steps that turn `from` into `to` (same size); null when a cell cannot be written as a step. */
async function cellSteps(sheetId: string, from: Sheet, to: Sheet): Promise<SheetStep[] | null> {
  const steps: SheetStep[] = [];
  const refs = [...new Set([...Object.keys(from.cells), ...Object.keys(to.cells)])].sort();
  for (const ref of refs) {
    const old = Object.hasOwn(from.cells, ref) ? from.cells[ref]! : undefined;
    const next = Object.hasOwn(to.cells, ref) ? to.cells[ref]! : undefined;
    if (old !== undefined && next !== undefined && sameCell(old, next)) continue;
    if (next === undefined) {
      steps.push({ type: "cellClear", sheetId, ref, removedSha256: await sheetCellSha256(old!) });
      continue;
    }
    const replacedSha256 = old === undefined ? undefined : await sheetCellSha256(old);
    const base = { type: "cellSet" as const, sheetId, ref, ...(replacedSha256 === undefined ? {} : { replacedSha256 }) };
    if (next.formula !== undefined) steps.push({ ...base, formula: next.formula });
    else if (next.value !== null) steps.push({ ...base, value: next.value });
    else return null;
  }
  return steps;
}

/** Check which structural changes the journal format can represent before accepting a grid edit. */
function canRecordChange(before: SheetDocument, after: SheetDocument): boolean {
  return before.sheets.length === after.sheets.length && before.sheets.every((from, index) => {
    const to = after.sheets[index]!;
    const rows = Math.abs(to.rows - from.rows);
    const columns = Math.abs(to.columns - from.columns);
    return from.id === to.id && (rows === 0 || columns === 0) && rows <= 1 && columns <= 1;
  });
}

/**
 * The steps that turn `before` into `after`, or null when the change is not expressible in
 * ductus-sheet-steps-v1 (a sheet added or removed, a jump of more than one row or column). What is returned is
 * verified: applied to `before` it gives exactly `after`. Exported for the tests.
 */
export async function stepsBetween(before: SheetDocument, after: SheetDocument): Promise<SheetStep[] | null> {
  if (!canRecordChange(before, after)) return null;
  let working = before;
  const steps: SheetStep[] = [];
  for (let i = 0; i < before.sheets.length; i += 1) {
    const from = before.sheets[i]!;
    const to = after.sheets[i]!;
    const push = async (step: SheetStep): Promise<boolean> => {
      const applied = await applySheetSteps(working, [step]);
      if (!applied.ok) return false;
      working = applied.doc;
      steps.push(step);
      return true;
    };
    const current = () => working.sheets[i]!;
    if (from.name !== to.name && !(await push({ type: "sheetRename", sheetId: to.id, name: to.name, replacedSha256: await sheetTextSha256(from.name) }))) return null;
    const dRows = to.rows - from.rows;
    const dCols = to.columns - from.columns;
    if (dRows !== 0 || dCols !== 0) {
      const axis = dRows !== 0 ? "row" : "column";
      const grow = (dRows || dCols) > 0;
      const limit = (axis === "row" ? from.rows : from.columns) + (grow ? 1 : 0);
      // Cheap first: the position is the one whose shift of the cells leaves the fewest differences (no hashing).
      let best: { at: number; cost: number } | null = null;
      for (let at = 1; at <= limit; at += 1) {
        const cost = shiftCost(current(), to, axis, at, grow);
        if (best === null || cost < best.cost) best = { at, cost };
      }
      if (best === null) return null;
      const at = best.at;
      const step: SheetStep = grow
        ? (axis === "row" ? { type: "rowInsert", sheetId: to.id, row: at } : { type: "columnInsert", sheetId: to.id, column: at })
        : (axis === "row"
          ? { type: "rowRemove", sheetId: to.id, row: at, removedSha256: await sheetCellsSha256(cellsOfLine(current(), "row", at)) }
          : { type: "columnRemove", sheetId: to.id, column: at, removedSha256: await sheetCellsSha256(cellsOfLine(current(), "column", at)) });
      best = { at, cost: 0 };
      const chosen = { step };
      if (!(await push(chosen.step))) return null;
    }
    const rest = await cellSteps(to.id, current(), to);
    if (rest === null) return null;
    for (const step of rest) if (!(await push(step))) return null;
  }
  const check = await applySheetSteps(before, steps);
  if (!check.ok || canonicalSheetDocument(check.doc) !== canonicalSheetDocument(after)) return null;
  return steps;
}

// ---------------------------------------------------------------- session

const STICKY: ReadonlySet<SyncState> = new Set(["CONFLICT", "RECOVERY_REQUIRED"]);
const SAVE_DEBOUNCE_MS = 800;

export type SheetSession =
  | { phase: "loading" }
  | { phase: "blocked" }
  | { phase: "unavailable" }
  | { phase: "signed-out" }
  | { phase: "recovery"; document: SheetDocument | null; state: SyncState }
  | { phase: "ready"; documentId: string; document: SheetDocument; readOnly: boolean; state: SyncState; stopped: boolean; journalHalted: boolean; refused: boolean;
      beforeImport: (before: SheetDocument, wanted: () => boolean) => Promise<boolean>;
      locked: boolean; canCompare: boolean; compare: () => Promise<SheetOffer | null>; release: () => void;
      decide: (offer: SheetOffer, choice: "mine" | "server") => Promise<boolean>;
      recordingFailed: boolean; getWorkingDocument: () => SheetDocument; onChange: (next: SheetDocument) => boolean };

const noBrowserStorage = () => typeof navigator === "undefined" || !navigator.locks || typeof indexedDB === "undefined" || !indexedDB;

async function verifiedSheet(documentId: string, work: OpenedWork): Promise<VerifiedWorkOpening | null> {
  // The client's open answer (src/client/evidence-ingest.ts) names only "slides": this page is mounted only for a work
  // whose assignment row says spreadsheet (kind-port.ts), so the opening is checked as one. A text or slides snapshot
  // does not verify as a sheet, so a work of another kind ends in "unavailable", never in an empty grid.
  if (work.documentKind === "slides") return null;
  const verified = await verifyWorkOpening(documentId, { ...work, documentKind: "spreadsheet" });
  return verified?.documentKind === "spreadsheet" ? verified : null;
}

/** The status the bar may claim: nothing while there is no state, the block for a second tab. */
export function sheetStatusOf(session: SheetSession): StatusSave | null {
  if (session.phase === "blocked") return { state: "LOCAL_DURABLE", receiptSigned: false, blocked: true };
  if (session.phase === "recovery") return { state: session.state === "CONFLICT" ? "CONFLICT" : "RECOVERY_REQUIRED", receiptSigned: false, blocked: false };
  if (session.phase !== "ready") return null;
  return { state: session.state, receiptSigned: session.state === "SYNCED", blocked: false };
}

export function useSheetSession(assignmentId: string, attempt = 0): SheetSession {
  const [session, setSession] = useState<SheetSession>({ phase: "loading" });
  const documentIdRef = useRef<string | null>(null);

  useEffect(() => {
    setSession({ phase: "loading" });
    if (noBrowserStorage()) { setSession({ phase: "unavailable" }); return; }
    let disposed = false;
    const abort = new AbortController();
    let channel: BroadcastChannel | null = null;
    let mark: SessionMark | null = null;
    const current = () => !disposed && !(mark && hasEnded(browserMarkStore(), mark));

    const runSession = async (scope: string, documentId: string, opened: OpenedWork | null, verified: VerifiedWorkOpening) => {
      const journal = new AtomicDexieJournal(scope);
      const dispose = () => { journal.close(); };
      try {
        let closed = opened?.submitted === true;
        let locked = false;
        let decision: Promise<boolean> | null = null;
        const active = () => current() && !closed && !abort.signal.aborted;
        const recovery = sheetRecovery(journal, verified, stepsBetween, async () => {
          const answer = await openWork(assignmentId, guardedFetch(browserTransport, active));
          if (answer.status !== "opened") return null;
          if (answer.work.documentId === documentId && answer.work.submitted && locked && current()) {
            closed = true;
            publish();
          }
          return answer.work;
        }, active);
        let contents = await journal.readEvidence(documentId, verified);
        if (contents.meta && contents.pending.length === 0) {
          const preserved = await recovery.resume(contents, opened);
          if (!current()) return dispose();
          if (preserved) {
            setSession({ phase: "recovery", document: preserved, state: "RECOVERY_REQUIRED" });
            return await hold(dispose);
          }
          contents = await journal.readEvidence(documentId, verified);
        }
        const meta = contents.meta;
        if (opened !== null && contents.pending.length === 0 && meta?.evidenceStopped === undefined && !(meta && STICKY.has(meta.state))) {
          try {
            await journal.startEvidence(documentId, { ...opened, documentKind: "spreadsheet" } as never, new Date().toISOString(), verified);
          } catch (error) {
            // A journal ahead of a late answer keeps its own chain.
            if (!meta?.evidenceHead) throw error;
          }
          contents = await journal.readEvidence(documentId, verified);
        }
        if (contents.meta && STICKY.has(contents.meta.state)) {
          const doc = contents.snapshot?.document as unknown as SheetDocument | undefined;
          setSession({ phase: "recovery", document: doc?.kind === "spreadsheet" ? doc : null, state: contents.meta.state });
          return await hold(dispose);
        }
        const saver = new SheetSaver(journal, documentId, verified);
        const load = await saver.load();
        if (disposed) return dispose();
        if (load.kind !== "ready") { setSession({ phase: "unavailable" }); return await hold(dispose); }

        let working = load.document;
        const getWorkingDocument = () => working;
        let pendingChanges = 0;
        let recordingFailed = false;
        let syncedHere = false;
        let syncing = false;
        let refused = undelivered(contents);
        let retryOnly = false;
        let timer: ReturnType<typeof setTimeout> | null = null;
        let queue = Promise.resolve();
        let runner: DrainRunner | null = null;
        const closedWatch = opened === null ? null : watchClosedBySubmission(guardedFetch(browserTransport, current), async () => {
          const again = await openWork(assignmentId, guardedFetch(browserTransport, current));
          return again.status === "opened" && again.work.submitted;
        });
        if (opened !== null && !closed) {
          const drainJournal = {
            beginSend: (id: string, sent: unknown) => journal.beginSend(id, sent as never),
            recordAnswer: (id: string, sent: unknown, outcome: unknown, state: unknown) => journal.recordAnswer(id, sent as never, outcome as never, state as never),
            read: (id: string) => journal.readEvidence(id, verified),
          } as unknown as DrainJournal;
          runner = createDrainRunner<QueuedTransaction>({
            journal: drainJournal,
            transport: createEvidenceTransport(closedWatch!.fetchImpl, tabCommitProtocol, verified),
            verifyFor: evidenceVerifierFor(opened),
          });
        }

        // The state the journal holds after the last drain step; null until a step ran since the last local save.
        let drained: SyncState | null = null;
        const publish = () => {
          // An ended session (sign-out in another tab, page left) never shows an editable grid again.
          if (disposed || abort.signal.aborted) return;
          const snap = saver.snapshot();
          const stored = drained ?? snap.state;
          let state: SyncState = stored;
          if (STICKY.has(stored)) return setSession({ phase: "recovery", document: working, state: stored });
          if (snap.failure?.kind === "journal" || recordingFailed) state = "ERROR";
          else if (pendingChanges > 0 || snap.pendingEvents > 0 || timer !== null) state = "EDITING";
          else if (syncing) state = "SYNCING";
          else if (stored === "SYNCING") state = "LOCAL_DURABLE";
          else if (stored === "SYNCED" && !syncedHere) state = "LOCAL_DURABLE";
          setSession({
            phase: "ready", documentId, document: working, readOnly: closed, state, getWorkingDocument, onChange, recordingFailed,
            stopped: snap.failure?.kind === "evidence_stopped", journalHalted: snap.failure?.kind === "journal", refused: retryOnly,
            locked, compare, decide, release, beforeImport,
            canCompare: !closed && !syncing && refused && !recordingFailed && snap.failure?.kind !== "journal",
          });
        };

        const drive = async () => {
          if (runner === null || locked || closed || disposed || !readOnline(globalThis.window)) return;
          if (syncing) return;
          syncing = true;
          publish();
          try {
            for (;;) {
              const result = await runner.step(documentId);
              retryOnly = result.kind === "needs_retry";
              if (result.kind === "sent" && result.state === "SYNCED") syncedHere = true;
              // The journal's own state after the step: an acknowledged send, or a conflict that needs the recovery card.
              const rows = await journal.readEvidence(documentId, verified);
              refused = undelivered(rows);
              if (rows.meta) drained = rows.meta.state;
              if (drained !== null && STICKY.has(drained)) { publish(); return; }
              if (result.kind === "sent") continue;
              if (result.kind === "waiting" && !disposed) {
                setTimeout(() => void drive(), Math.max(0, result.notBefore - Date.now()));
              }
              break;
            }
          } catch { /* the row stays owed; the next save or the network coming back sends it again */ }
          syncing = false;
          publish();
        };

        // Local recording (edit, flush) is one queue; draining to the server is not in it, so a slow request
        // never holds back the next edit (each edit is recorded against the newest document).
        const flush = (send = true) => {
          if (timer !== null) { clearTimeout(timer); timer = null; }
          const saved = (queue = queue.then(async () => {
            await saver.flush();
            if (saver.snapshot().failure?.kind === "evidence_stopped") refused = undelivered(await journal.readEvidence(documentId, verified));
            drained = null;
            publish();
          }).catch(() => { recordingFailed = true; publish(); }));
          return send ? saved.then(() => drive()) : saved;
        };

        async function beforeImport(before: SheetDocument, wanted: () => boolean) {
          const valid = () => active() && !locked && working === before && !recordingFailed &&
            readOnline(globalThis.window) && wanted();
          if (!opened || !valid()) return false;
          await flush();
          if (!valid() || pendingChanges || syncing || saver.snapshot().failure) return false;
          const rows = await journal.readEvidence(documentId, verified);
          return sheetImportPoint(documentId, before, rows, async () => {
            const answer = await openWork(assignmentId, guardedFetch(browserTransport, valid));
            if (answer.status !== "opened" || answer.work.documentId !== documentId ||
              answer.work.evidenceDomainId !== opened.evidenceDomainId) return null;
            if (answer.work.submitted && active()) { closed = true; publish(); }
            return answer.work;
          }, valid);
        }

        // Lock synchronously before awaiting the last accepted edit. A stopped saver writes
        // another snapshot on every flush, so pagehide must not advance the sequence mid-choice.
        async function compare() {
          if (!active() || syncing || decision) return null;
          locked = true;
          publish();
          await queue;
          await flush(false);
          if (!active() || !locked || recordingFailed || saver.snapshot().failure?.kind === "journal") return null;
          return recovery.offer(working);
        }
        function release() {
          if (!locked || decision) return;
          locked = false;
          publish();
        }
        async function decide(shown: SheetOffer, choice: "mine" | "server") {
          if (!active() || !locked || syncing || decision || working !== shown.mine) return false;
          decision = recovery.decide(shown, choice).catch(() => false);
          const adopted = await decision;
          if (!adopted) decision = null;
          return adopted;
        }

        function onChange(next: SheetDocument): boolean {
          if (locked || closed || disposed || abort.signal.aborted || recordingFailed || saver.snapshot().failure?.kind === "journal") return false;
          const before = working;
          if (!canRecordChange(before, next)) return false;
          // The next grid action uses this document immediately. Recording retains the exact pair for each action.
          working = next;
          const at = Date.now();
          pendingChanges += 1;
          queue = queue.then(async () => {
            try {
              if (recordingFailed || saver.snapshot().failure?.kind === "journal") return;
              const steps = await stepsBetween(before, next);
              if (steps === null) {
                recordingFailed = true;
                return;
              }
              if (steps.length === 0) return;
              syncedHere = false;
              drained = null;
              await saver.edit({ steps, document: next, at });
              if (timer !== null) clearTimeout(timer);
              timer = locked ? null : setTimeout(() => { timer = null; void flush(); }, SAVE_DEBOUNCE_MS);
            } catch {
              // Later pairs start from unrecorded work. Keep it visible and stop recording at this boundary.
              recordingFailed = true;
            } finally {
              pendingChanges -= 1;
              publish();
            }
          });
          publish();
          return true;
        }

        const leave = () => { if (!locked) void flush(); };
        const hide = () => { if (document.visibilityState === "hidden") leave(); };
        globalThis.addEventListener?.("pagehide", leave);
        document.addEventListener("visibilitychange", hide);
        const onlineAgain = () => void drive();
        globalThis.addEventListener?.("online", onlineAgain);
        const unwatch = closedWatch?.watch(() => { closed = true; publish(); }) ?? (() => {});
        publish();
        void drive();

        await hold(() => {});
        globalThis.removeEventListener?.("pagehide", leave);
        globalThis.removeEventListener?.("online", onlineAgain);
        document.removeEventListener("visibilitychange", hide);
        unwatch();
        if (!await decision) await flush(false);
        dispose();
      } catch {
        if (!disposed) setSession({ phase: "unavailable" });
        dispose();
      }
    };

    /** Held for the life of the page. */
    const hold = async (after: () => void) => {
      if (!abort.signal.aborted) await new Promise<void>((resolve) => abort.signal.addEventListener("abort", () => resolve(), { once: true }));
      after();
    };

    void (async () => {
      const read = await readJournalScope().catch(() => ({ kind: "unavailable" as const }));
      if (disposed) return;
      if (read.kind === "signedOut") return setSession({ phase: "signed-out" });
      if (read.kind !== "scope") return setSession({ phase: "unavailable" });
      mark = read.session;
      if (hasEnded(browserMarkStore(), read.session)) return setSession({ phase: "signed-out" });
      const outcome = await openWork(assignmentId, guardedFetch(browserTransport, () => !disposed)).catch(() => null);
      if (disposed) return;
      let opened: OpenedWork | null = null;
      let verified: VerifiedWorkOpening | null = null;
      let documentId = documentIdRef.current;
      if (outcome?.status === "opened") {
        opened = outcome.work;
        documentId = outcome.work.documentId;
        verified = await verifiedSheet(documentId, outcome.work).catch(() => null);
      } else if (documentId !== null) {
        // Offline: the stored verified opening of this work, only if it is a spreadsheet's.
        const probe = new AtomicDexieJournal(read.scope);
        const stored = await probe.readVerifiedWork(documentId).catch(() => null);
        probe.close();
        verified = stored?.documentKind === "spreadsheet" ? stored : null;
      }
      if (disposed) return;
      if (documentId === null || verified === null) return setSession({ phase: "unavailable" });
      documentIdRef.current = documentId;
      if (typeof BroadcastChannel !== "undefined") {
        channel = new BroadcastChannel(SESSION_END_CHANNEL);
        channel.onmessage = () => {
          if (mark && hasEnded(browserMarkStore(), mark)) { setSession({ phase: "signed-out" }); abort.abort(); }
        };
      }
      const name = `ductus-journal:${read.scope}:${documentId}`;
      const id = documentId;
      const ok = verified;
      const guarded = () => runSession(read.scope, id, opened, ok);
      await navigator.locks.request(name, { ifAvailable: true }, async (lock) => {
        if (lock !== null) return guarded();
        if (disposed) return;
        setSession({ phase: "blocked" });
        await navigator.locks.request(name, { signal: abort.signal }, () => guarded()).catch(() => {});
      });
    })();

    return () => { disposed = true; abort.abort(); channel?.close(); };
  }, [assignmentId, attempt]);

  return useMemo(() => session, [session]);
}

// ---------------------------------------------------------------- page

type Frame = {
  assignmentId: string;
  course: string | null;
  title: string | null;
  topBar: ReactNode;
  length: React.ComponentProps<typeof StatusBar>["length"];
  onRetry: () => void;
  exerciseFeedback?: ((documentId: string) => ReactNode) | undefined;
};

/** An unreadable kind opens no session: nothing is read or written for a work that is not known to be a spreadsheet. */
export function SheetPage({ unreadable, ...frame }: Frame & { unreadable: boolean }) {
  if (unreadable) {
    return (
      <EditorPage course={frame.course} title={frame.title} topBar={frame.topBar} status={<StatusBar save={null} readOnly={false} length={frame.length} />}>
        <Card title={t.kindUnavailableTitle}>
          <LoadAlert body={t.kindUnavailableBody} />
          <Button tone="secondary" onClick={frame.onRetry}>{t.retry}</Button>
        </Card>
      </EditorPage>
    );
  }
  return <SessionPage {...frame} />;
}

function SessionPage({ assignmentId, course, title, topBar, length, onRetry, exerciseFeedback }: Frame) {
  const [attempt, setAttempt] = useState(0);
  const session = useSheetSession(assignmentId, attempt);
  const retry = useCallback(() => { setAttempt((n) => n + 1); onRetry(); }, [onRetry]);
  const submitted = session.phase === "ready" && session.readOnly;
  return (
    <EditorPage course={course} title={title} topBar={topBar} status={<StatusBar save={sheetStatusOf(session)} readOnly={submitted} length={length} />}>
      <Body session={session} retry={retry} assignmentId={assignmentId} title={title} />
      {session.phase === "ready" && !session.stopped && exerciseFeedback?.(session.documentId)}
    </EditorPage>
  );
}

function Body({ session, retry, assignmentId, title }: { session: SheetSession; retry: () => void; assignmentId: string; title: string | null }) {
  const [refusal, setRefusal] = useState(false);
  const finishEdit = useRef<(() => boolean) | null>(null);
  switch (session.phase) {
    case "loading": return <SheetGrid state="loading" document={null} onChange={() => {}} />;
    case "blocked": return <Card title={t.blockedTitle}><p role="status">{t.blockedBody}</p></Card>;
    case "signed-out": return <Card title={t.signedOutTitle}><p role="status">{t.signedOutBody}</p></Card>;
    case "unavailable": return (
      <Card title={t.unavailableTitle}>
        <LoadAlert body={t.unavailableBody} />
        <Button tone="secondary" onClick={retry}>{t.retry}</Button>
      </Card>
    );
    case "recovery": return (
      <Card title={t.recoveryTitle}>
        <p role="alert">{t.recoveryBody}</p>
        {session.document !== null && <SheetGrid state="ready" document={session.document} onChange={() => {}} readOnly />}
      </Card>
    );
    case "ready": return (
      <>
        {session.readOnly && <p role="status">{t.submittedNote}</p>}
        {session.canCompare ? <Undelivered session={session} finishEdit={() => finishEdit.current?.() === true} retry={retry} />
          : session.stopped ? <p role="alert">{t.stoppedNote}</p> : session.refused ? <p role="alert">{t.refusedNote}</p> : null}
        {(session.journalHalted || session.recordingFailed) && <p role="alert">{t.journalNote}</p>}
        {refusal && <p role="alert">{t.notRecordable}</p>}
        <SheetGrid state="ready" document={session.document} finishEdit={finishEdit} getWorkingDocument={session.getWorkingDocument}
          readOnly={session.readOnly || session.locked || session.journalHalted || session.recordingFailed}
          onChange={(next) => {
            const ok = session.onChange(next);
            setRefusal(!ok);
            return ok;
          }} />
        <SavedVersions key={session.documentId} documentId={session.documentId} path={`/student/radni-prostor/${assignmentId}`} kind="spreadsheet" />
        <div inert={session.locked}>
          <SheetImport key={session.documentId}
            beforeReplace={async (doc, wanted) => {
              // An unfinished cell (including a draft entered during the request) must survive a stale preview.
              const current = () => wanted() && finishEdit.current?.() === true && wanted();
              return current() && await session.beforeImport(doc, wanted) && current();
            }}
            getDocument={session.getWorkingDocument} readOnly={session.readOnly || session.journalHalted || session.recordingFailed}
            onChange={(next) => {
              const ok = session.onChange(next);
              setRefusal(!ok);
              return ok;
            }} />
        </div>
        <SheetExport documentId={session.documentId} key={session.documentId} title={title} here={`/student/radni-prostor/${assignmentId}`}
          readVersion={async signal => {
            const answer = await openWork(assignmentId, guardedFetch(browserTransport, () => !signal?.aborted));
            if (answer.status === "unauthenticated") return { kind: "signed-out" };
            if (answer.status === "not_found") return { kind: "not-found" };
            if (answer.status !== "opened") return { kind: "unavailable" };
            const version = await verifiedSheet(session.documentId, answer.work);
            if (!version) return { kind: "source-mismatch" };
            if (version.revision === 0) return { kind: "not-found" };
            return { kind: "verified", documentId: version.documentId, revision: version.revision, snapshotSha256: version.snapshotSha256 };
          }} />
      </>
    );
  }
}

const shared = messagesHr.editor.conflictDialog;
const dialog = messagesHr.editor.undeliveredDialog;

function SheetDifferences({ shown }: { shown: SheetOffer }) {
  const parts: { kind: "removed" | "added"; text: string }[] = [];
  const text = (sheet: Sheet, other?: Sheet) => {
    const cells = Object.entries(sheet.cells).filter(([ref, cell]) => !other?.cells[ref] || !sameCell(cell, other.cells[ref]!));
    return [t.sheetSize(sheet.name, sheet.rows, sheet.columns), ...cells.map(([ref, cell]) => {
      const value = JSON.stringify(cell.value);
      return ref + ": " + (cell.formula === undefined ? value : cell.formula + (cell.value === null ? "" : " (" + value + ")"));
    })].join("\n");
  };
  const a = shown.server.sheets, b = shown.mine.sheets;
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const before = a[i], after = b[i];
    const left = before && text(before, after), right = after && text(after, before);
    const replaced = before && after && before.id !== after.id;
    if (left === right && !replaced) continue;
    if (left) parts.push({ kind: "removed", text: shared.details.server + "\n" + left + "\n" });
    if (right) parts.push({ kind: "added", text: shared.details.device + "\n" + right + (replaced ? "\n" + t.replaced : "") + "\n" });
  }
  return parts.length ? <div className={styles.text} data-both><DiffView parts={parts} /></div> : <p className={oglStyles.note}>{t.equal}</p>;
}

function Undelivered({ session, retry, finishEdit }: {
  session: Extract<SheetSession, { phase: "ready" }>; retry: () => void; finishEdit: () => boolean;
}) {
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState<SheetOffer | null | undefined>();
  const [working, setWorking] = useState(false);
  const [failed, setFailed] = useState(false);
  const reading = useRef(0);
  const chosen = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    if (shown) { chosen.current?.focus(); chosen.current = null; }
  }, [shown]);
  const { release } = session;
  useEffect(() => () => { ++reading.current; release(); }, [release]);
  const read = async () => {
    const id = ++reading.current;
    setShown(undefined);
    const next = await session.compare().catch(() => null);
    if (id === reading.current) setShown(next);
  };
  const choose = async (choice: "mine" | "server", button: HTMLButtonElement) => {
    if (!shown || working) return;
    chosen.current = button;
    const id = reading.current;
    setWorking(true);
    const done = await session.decide(shown, choice);
    if (id !== reading.current) return;
    if (done) { retry(); return; }
    setWorking(false);
    setFailed(true);
    void read();
  };
  return <>
    <LoadAlert body={dialog.title} />
    <button type="button" className="btn editor-conflict" onClick={() => {
      if (!finishEdit()) return;
      setOpen(true); setFailed(false); void read();
    }}>{shared.open}</button>
    {open && createPortal(<Dialog open sheet wide title={dialog.title} dismissible={!working} onClose={() => {
      if (!working) { ++reading.current; release(); chosen.current = null; setOpen(false); }
    }}>
      <OglScope />
      <OglInfoBox title={t.introTitle}>{t.intro}</OglInfoBox>
      {shown === undefined ? <p role="status" className={oglStyles.note}>{shared.loading}</p>
        : shown === null ? <p role="alert" className={oglStyles.note}>{t.compareUnavailable} <button type="button" className={oglStyles.quiet} onClick={() => void read()}>{shared.retry}</button></p>
        : <SheetDifferences shown={shown} />}
      <div className={styles.choices}>
        <OglEntry title={t.keepMine} small={t.keepMineHelp} onClick={event => void choose("mine", event.currentTarget)} disabled={working || !shown} />
        <OglEntry title={dialog.takeServer} small={t.takeServerHelp} onClick={event => void choose("server", event.currentTarget)} disabled={working || !shown} />
      </div>
      {working && <p role="status" className={oglStyles.note}>{shared.working}</p>}
      {failed && <p role="alert" className={oglStyles.error}>{t.failed}</p>}
    </Dialog>, document.body)}
  </>;
}
