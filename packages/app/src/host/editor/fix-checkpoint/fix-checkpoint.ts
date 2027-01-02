import type { Editor } from "@tiptap/core";
import type { Transaction } from "@tiptap/pm/state";
import type { IsolatedEdit } from "../../../../../../src/components/editor/isolated-edit";
import { postTimeMachineCheckpoint } from "../../../../../../src/client/time-machine";

import { fixCheckpointHr as t } from "./messages.hr";

export type FixResult = { applied: boolean; message?: string };
export type CommitFix = (transaction: Transaction, current: () => boolean) => Promise<FixResult>;

// R-139. The writer holds the document and verifies the journal against the
// visible text. A point on a different revision never authorizes a repair.
export function commitFixWithPoint(editor: Editor | null, id: string | undefined, isolated: IsolatedEdit | null,
  save = postTimeMachineCheckpoint): CommitFix {
  return async (transaction, current) => {
    const stopped = { applied: false, message: t.stopped };
    if (!id || !editor || !isolated || editor.isDestroyed || !editor.isEditable || editor.view.composing ||
      transaction.before !== editor.state.doc || !transaction.docChanged || !current()) return stopped;
    // Without a connection there is no point to keep: say so at once, instead of holding the sheet until the wait runs out.
    if (typeof navigator !== "undefined" && navigator.onLine === false) return stopped;
    const valid = () => current() && !editor.isDestroyed && !editor.view.composing && editor.state.doc === transaction.before;
    const result = await isolated.run(async context => {
      if (context.editor !== editor || !valid() || !context.current() || context.before.revision < 1) return false;
      const point = await save(id, t.name, undefined, context.before.revision);
      if ((point.kind !== "saved" && point.kind !== "alreadySaved") || point.revision !== context.before.revision) return false;
      return valid() && context.current() && context.apply(transaction);
    }, { wanted: valid });
    if (result.kind === "confirmed" && result.value) return { applied: true };
    if (result.kind === "unchanged") return stopped;
    if (result.kind === "pending" || result.kind === "confirmed" || result.applied) return { applied: true, message: t.check };
    return stopped;
  };
}

/** An offered change: through the point where the work has one (`commit`), otherwise at once. */
export function withPoint(commit: CommitFix | undefined, editor: Editor, transaction: Transaction, done: (result: FixResult) => void): void {
  if (!commit) {
    editor.view.dispatch(transaction);
    return done({ applied: true });
  }
  void commit(transaction, () => !editor.isDestroyed).then(done);
}
