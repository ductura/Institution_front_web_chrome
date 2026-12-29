import type { Editor } from "@tiptap/core";
import type { Transaction } from "@tiptap/pm/state";
import type { IsolatedEdit } from "@/components/editor/isolated-edit";
import { postTimeMachineCheckpoint } from "@/client/time-machine";
import { bibliographyStudentHr as t } from "./messages.hr";

// R-139. Both decisions change the bibliography in one normal recorded transaction.
// Applying can remove the pair from the panel before the receipt arrives, so settle it synchronously.
export async function mergeAtPoint(editor: Editor, documentId: string, isolated: IsolatedEdit | null, tr: Transaction,
  current: () => boolean, settle: () => boolean, sameRecords = () => true): Promise<boolean> {
  const wanted = () => current() && !editor.isDestroyed && !editor.view.composing && editor.state.doc === tr.before;
  if (!documentId || !isolated || !wanted() || !editor.isEditable || !tr.docChanged) return false;
  let merged = false;
  await isolated.run(async context => {
    const revision = context.before.revision;
    if (context.editor !== editor || !wanted() || !context.current() || !Number.isSafeInteger(revision) || revision < 1) return false;
    const point = await postTimeMachineCheckpoint(documentId, t.mergePoint, undefined, revision);
    if ((point.kind !== "saved" && point.kind !== "alreadySaved") || point.revision !== revision ||
      !wanted() || !context.current() || !sameRecords() || !context.apply(tr)) return false;
    merged = settle();
    return merged;
  }, { wanted });
  return merged;
}
