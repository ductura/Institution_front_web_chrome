import type { Editor } from "@tiptap/core";
import { Plugin, PluginKey, type Transaction } from "@tiptap/pm/state";
import { closeHistory } from "@tiptap/pm/history";
import type { LivePublisher } from "../../client/live-publisher";
import { canonicalizeJcs } from "../../../packages/editor-core/src/document/forensics/jcs";
import type { EvidenceSession, SheetDocument } from "./evidence-session";

/** A document and chain boundary confirmed by the existing evidence path. */
export type EditBoundary = {
  document: SheetDocument;
  revision: number;
  segmentHash: string | null;
  localSeq: number;
};

export type IsolatedEditContext = {
  editor: Editor;
  before: EditBoundary;
  current(): boolean;
  project(transaction: Transaction): SheetDocument | null;
  /** One normal recorded transaction; other document changes are held until its boundary is saved. */
  apply(transaction: Transaction): boolean;
  /** After this run ends without applying: reacquire once on the same boundary and writer lifetime.
   * The operation may be retried after a temporary hold, so it must not repeat a remote decision. */
  resume<T>(operation: (context: IsolatedEditContext) => Promise<T>, stillValid: () => boolean): Promise<IsolatedEditResult<T>>;
};

export type IsolatedEditResult<T> =
  | { kind: "confirmed"; value: T; before: EditBoundary; after: EditBoundary;
      recordRestore?(): Promise<"confirmed" | "waiting" | "signedOut" | "refused"> }
  | { kind: "unchanged"; value: T; before: EditBoundary }
  | { kind: "pending"; value: T; before: EditBoundary; target: EditBoundary;
      /** Tracks only this segment, even if later edits have been made. */
      receipt(): Promise<"confirmed" | "waiting" | "signedOut">;
      recordRestore?(): Promise<"confirmed" | "waiting" | "signedOut" | "refused"> }
  | { kind: "unavailable" | "conflict" | "signedOut"; applied: boolean };

export type IsolatedEdit = {
  run<T>(operation: (context: IsolatedEditContext) => Promise<T>, options?: {
    /** Suggestions are calculated against the live document; restores need only the evidence boundary. */
    publishBefore?: boolean;
    restoreFromRevision?: number;
    /** Asked until the change is applied: false gives the sheet back at once and applies nothing. */
    wanted?: () => boolean;
  }): Promise<IsolatedEditResult<T>>;
};

type Run = {
  editor: Editor;
  evidence: EvidenceSession;
  publisher: LivePublisher | null;
  /** Same mounted document, held lock and sign-in; deliberately independent of temporary editability. */
  current(): boolean;
  /** The same writable editor still belongs here, even while a preview temporarily holds publication. */
  canResumeEditing?(): boolean;
  signedOut(): boolean;
};

/** A change so marked stays in the undo step it follows (an offer about the text just pasted); any other starts its own. */
export const JOINS_UNDO_STEP = "joinsUndoStep";

/** The longest the sheet stays held for the server's answers. */
export const ISOLATED_EDIT_MS = 20_000;

const heldEditors = new WeakSet<Editor>();

/** Whether the work is open for writing; the short hold of a special edit does not count as closing it. */
export const editableOrHeld = (editor: Editor) => editor.isEditable || heldEditors.has(editor);

/** Serializes special edits through the ordinary recorder, journal, drain and receipt verifier. */
export function createIsolatedEdit(deps: {
  read(): Run | null;
  flush(): Promise<void>;
  project(transaction: Transaction): SheetDocument | null;
  /** All waiting for the server while the sheet is held, taken together. */
  withinMs?: number;
  pollMs?: number;
  /** The sheet is held and takes no typing (true), or is given back (false). */
  onHold?(held: boolean): void;
}): IsolatedEdit {
  const within = deps.withinMs ?? ISOLATED_EDIT_MS;
  const poll = deps.pollMs ?? 50;
  const wait = async <T>(run: Run, read: () => T | null | Promise<T | null>, until: number,
    wanted: () => boolean = () => true): Promise<T | null> => {
    while (run.current() && wanted()) {
      const value = await read();
      if (value !== null) return value;
      const state = run.evidence.snapshot();
      if (state.failure || state.refused || state.stopped || state.closedBy || Date.now() >= until) return null;
      await new Promise<void>((resolve) => setTimeout(resolve, poll));
    }
    return null;
  };

  const executor = {
    async run<T>(operation: (context: IsolatedEditContext) => Promise<T>,
      options: { publishBefore?: boolean; restoreFromRevision?: number; wanted?: () => boolean } = {}, onTemporaryHold?: () => void): Promise<IsolatedEditResult<T>> {
      const owner = deps.read();
      const run = owner && { ...owner, current: () => {
        const current = owner.current();
        if (!current && owner.canResumeEditing?.()) onTemporaryHold?.();
        return current;
      } };
      if (!run || !run.current() || !run.editor.isEditable || heldEditors.has(run.editor)) {
        if (run && heldEditors.has(run.editor) && (run.canResumeEditing?.() ?? run.current())) onTemporaryHold?.();
        return { kind: run?.signedOut() ? "signedOut" : "unavailable", applied: false };
      }
      const { editor, evidence } = run;
      const key = new PluginKey("isolated-edit");
      let permitted: Transaction | null = null;
      let applied = false;
      let cancelled = false;
      let canApply = true;
      let targetDocument: SheetDocument | null = null;
      let keepReceipt = false;
      let finished = false;
      let resumed = false;
      let resumedApplied = false;
      let off: () => void = () => {};
      const failure = () => ({ kind: run.signedOut() ? "signedOut" : "unavailable", applied } as const);
      const flushApplied = async () => {
        // A preview can stop this action while the same editor still owns its new text.
        // Unmount, sign-out and quiesce flush their own session before relinquishing it.
        if (applied && (run.canResumeEditing?.() ?? run.current())) {
          await deps.flush();
          await evidence.locallySettled();
        }
      };
      heldEditors.add(editor);
      editor.registerPlugin(new Plugin({
        key,
        // ProseMirror adds appendedTransaction metadata only after filtering. Its synchronous
        // plugin changes must run inside the authorized dispatch; a differing result fails below.
        filterTransaction: (transaction) => !transaction.docChanged || permitted !== null,
      }));
      editor.setEditable(false, false);
      deps.onHold?.(true);
      try {
        await deps.flush();
        await evidence.locallySettled();
        // One limit for every answer below, so slow ones never add up.
        const until = Date.now() + within;
        const wanted = options.wanted ?? (() => true);
        const before = await wait(run, () => evidence.boundary(), until, wanted);
        if (!before || !run.current()) return failure();
        const initial = editor.state.doc;
        const beforeBytes = canonicalizeJcs(before);
        const shown = deps.project(editor.state.tr);
        if (!shown || canonicalizeJcs(shown) !== canonicalizeJcs(before.document)) return failure();
        if (options.publishBefore) {
          const publisher = run.publisher;
          if (!publisher) return failure();
          publisher.offer(before.document);
          const published = await wait(run, () => publisher.confirmed(before.document) ? true : null, until, wanted);
          if (!published || !run.current()) return failure();
        }
        const seen = new Map<string, number>();
        let target: EditBoundary | null = null;
        let acknowledged = false;
        off = evidence.onCommitted(({ segmentHash, revision }) => {
          seen.set(segmentHash, revision);
          if (target?.segmentHash === segmentHash && target.revision === revision) { acknowledged = true; off(); }
        });
        const context: IsolatedEditContext = {
          editor, before, current: () => !cancelled && run.current(),
          async resume(operation, stillValid) {
            const stale = () => ({ kind: run.signedOut() ? "signedOut" : "conflict", applied: applied || resumedApplied } as const);
            if (!finished || resumed || applied) return stale();
            resumed = true;
            let invalid = false;
            const valid = () => {
              const next = deps.read();
              invalid ||= !stillValid() || !(run.canResumeEditing?.() ?? run.current()) ||
                !next || next.editor !== editor || next.evidence !== evidence || editor.state.doc !== initial;
              return !invalid;
            };
            while (valid()) {
              // Only another isolation or this writer's preview is temporary. Do not retry
              // journal failures, read-only work, a new writer or generic unavailable results.
              while (valid() && (heldEditors.has(editor) || !run.current())) {
                await new Promise<void>((resolve) => setTimeout(resolve, poll));
              }
              if (!valid()) return stale();
              let held = false;
              const result = await executor.run(async (fresh) => {
                if (!valid() || canonicalizeJcs(fresh.before) !== beforeBytes) {
                  invalid = true;
                  throw new Error("isolated boundary changed");
                }
                let attempted = false;
                const current = () => (attempted || valid()) && fresh.current();
                return operation({ ...fresh, current,
                  project: (transaction) => current() ? fresh.project(transaction) : null,
                  apply: (transaction) => {
                    if (attempted || !current()) return false;
                    attempted = true;
                    return fresh.apply(transaction);
                  },
                });
              }, {}, () => { held = true; });
              // apply() can return false after an appended transaction was actually recorded.
              // The run's applied flag, not the callback's return value, forbids a second dispatch.
              const changed = result.kind === "confirmed" || result.kind === "pending" ||
                (result.kind !== "unchanged" && result.applied);
              if (changed) { resumedApplied = true; return result; }
              if (!valid()) return stale();
              if (!held) return result;
            }
            return stale();
          },
          project: (transaction) => canApply && !cancelled && !applied && transaction.before.eq(initial) ? deps.project(transaction) : null,
          apply(transaction) {
            if (!canApply || cancelled || applied || !run.current() || !editor.state.doc.eq(initial) || !transaction.before.eq(initial) ||
                !transaction.docChanged || transaction.doc.eq(initial)) return false;
            const projected = deps.project(transaction);
            if (!projected || projected.schemaVersion !== before.document.schemaVersion) return false;
            permitted = transaction;
            const observed = ({ transaction: emitted }: { transaction: Transaction }) => {
              if (emitted === transaction) applied = true;
            };
            editor.on("transaction", observed);
            try {
              const dispatch = () => { editor.view.dispatch(transaction.getMeta(JOINS_UNDO_STEP) ? transaction : closeHistory(transaction)); return applied && editor.state.doc.eq(transaction.doc); };
              if (options.restoreFromRevision === undefined) dispatch();
              else evidence.withRestore(options.restoreFromRevision, before.revision, dispatch);
            }
            finally {
              permitted = null;
              editor.off("transaction", observed);
              // Preserve the exact recorded group even if the first journal read/write later aborts.
              if (applied) evidence.sealEditBoundary();
            }
            if (!editor.state.doc.eq(transaction.doc)) return false;
            targetDocument = projected;
            if (!applied) return false;
            // The following typing must not join this action's undo group.
            editor.view.dispatch(closeHistory(editor.state.tr));
            return true;
          },
        };
        let value: T;
        let decisionTimer: ReturnType<typeof setTimeout> | undefined;
        let wantedTimer: ReturnType<typeof setInterval> | undefined;
        try {
          value = await Promise.race([
            operation(context),
            new Promise<never>((_resolve, reject) => {
              const stop = (why: string) => { cancelled = true; reject(new Error(why)); };
              decisionTimer = setTimeout(() => stop("isolated decision timed out"), Math.max(0, until - Date.now()));
              if (options.wanted) wantedTimer = setInterval(() => { if (!applied && !wanted()) stop("isolated edit no longer wanted"); }, poll);
            }),
          ]);
        } catch {
          cancelled = true;
          await flushApplied();
          return failure();
        } finally { canApply = false; clearTimeout(decisionTimer); clearInterval(wantedTimer); }
        if (!run.current()) { await flushApplied(); return failure(); }
        if (!applied) return { kind: "unchanged", value, before };
        await deps.flush();
        await evidence.locallySettled();
        if (!run.current() || targetDocument === null) return failure();
        target = await evidence.isolatedTarget(before, targetDocument);
        if (!target || canonicalizeJcs(target.document) !== canonicalizeJcs(targetDocument)) return failure();
        acknowledged = seen.get(target.segmentHash!) === target.revision;
        const receipt = async (limit = Date.now() + within): Promise<"confirmed" | "waiting" | "signedOut"> => {
          if (!run.current()) { if (run.signedOut()) off(); return run.signedOut() ? "signedOut" : "waiting"; }
          if (acknowledged) { off(); return "confirmed"; }
          await wait(run, () => acknowledged ? true : null, limit);
          if (!run.current()) { if (run.signedOut()) off(); return run.signedOut() ? "signedOut" : "waiting"; }
          if (acknowledged) { off(); return "confirmed"; }
          return "waiting";
        };
        const answer = await receipt(until);
        const captured = target;
        const restore = options.restoreFromRevision === undefined ? {} : {
          recordRestore: async (): Promise<"confirmed" | "waiting" | "signedOut" | "refused"> => {
            if (!run.current()) return run.signedOut() ? "signedOut" : "waiting";
            const recorded = await evidence.recordRestore(captured);
            if (!run.current()) return run.signedOut() ? "signedOut" : "waiting";
            // "refused": the server will never take this label; the restored text itself is saved.
            return recorded === "recorded" ? "confirmed" : recorded;
          },
        };
        if (answer === "confirmed") return { kind: "confirmed", value, before, after: target, ...restore };
        if (answer === "signedOut") return failure();
        keepReceipt = true;
        return { kind: "pending", value, before, target, receipt: () => receipt(), ...restore };
      } catch {
        if (applied) {
          try { await flushApplied(); } catch { /* The existing save notice retains the failure. */ }
        }
        return failure();
      } finally {
        canApply = false;
        if (!keepReceipt) off();
        heldEditors.delete(editor);
        if (!editor.isDestroyed) {
          editor.unregisterPlugin(key);
          if (run.canResumeEditing?.() ?? run.current()) editor.setEditable(true, false);
        }
        deps.onHold?.(false);
        finished = true;
      }
    },
  };
  return { run: executor.run };
}
