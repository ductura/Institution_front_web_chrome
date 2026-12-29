import type { Editor } from "@tiptap/core";
import type { Transaction } from "@tiptap/pm/state";
import type { EditBoundary, IsolatedEdit } from "@/components/editor/isolated-edit";
import { postTimeMachineCheckpoint } from "@/client/time-machine";
import { canonicalizeJcs } from "../../../../../../editor-core/src/document/forensics/jcs";
import { REVISION_ZERO_V3_JCS, REVISION_ZERO_V4_JCS, REVISION_ZERO_V5_JCS } from "@/domain/document/revision-zero";
import { importPointHr } from "../../import/import-point.messages.hr";
import { bibliographyStudentHr as t } from "./messages.hr";

// R-139. Both decisions change the bibliography in one normal recorded transaction.
// Applying can remove the pair from the panel before the receipt arrives, so settle it synchronously.
export async function mergeAtPoint(editor: Editor, documentId: string, isolated: IsolatedEdit | null, tr: Transaction,
  current: () => boolean, settle: () => boolean, sameRecords = () => true,
  kind: "merge" | "import" = "merge", checkPair?: (before: EditBoundary) => Promise<boolean>): Promise<boolean> {
  const wanted = () => current() && !editor.isDestroyed && !editor.view.composing && editor.state.doc === tr.before;
  if (!documentId || !isolated || !wanted() || !editor.isEditable || !tr.docChanged) return false;
  let merged = false;
  await isolated.run(async context => {
    const revision = context.before.revision;
    if (context.editor !== editor || !wanted() || !context.current() || !sameRecords() ||
        !Number.isSafeInteger(revision) || revision < 0) return false;
    if (revision === 0) {
      // Only a genuinely empty first revision can be imported into without naming a saved version.
      if (kind !== "import" || context.before.segmentHash !== null) return false;
      const base = canonicalizeJcs(context.before.document);
      if (![REVISION_ZERO_V3_JCS, REVISION_ZERO_V4_JCS, REVISION_ZERO_V5_JCS].includes(base)) return false;
    } else {
      if (checkPair && (!await checkPair(context.before) || !wanted() || !context.current())) return false;
      const point = await postTimeMachineCheckpoint(documentId, kind === "import" ? importPointHr.name : t.mergePoint, undefined, revision);
      if ((point.kind !== "saved" && point.kind !== "alreadySaved") || point.revision !== revision) return false;
    }
    // A second tab could have registered either source while the checkpoint was pending.
    if (checkPair && (!wanted() || !context.current() || !await checkPair(context.before))) return false;
    if (!wanted() || !context.current() || !sameRecords() || !context.apply(tr)) return false;
    merged = settle();
    return merged;
  }, { wanted });
  return merged;
}
