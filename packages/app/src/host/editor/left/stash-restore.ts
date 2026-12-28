// ED-POB-84: "Vrati u tekst" takes a piece off the device's list only while its text stands in the work. The undo of
// that step puts the piece back on the list, and the redo takes it off again, so the text is always in one of the two.
import type { Editor } from "@tiptap/core";
import { isHistoryTransaction, redoDepth, undoDepth } from "@tiptap/pm/history";
import type { Transaction } from "@tiptap/pm/state";

import { dragToSheet, placeUnder } from "../sources-mention/source-drag";
import { restoreStashed, stashTransaction } from "./left-insert";
import { parseStash, readJson, stashRemove, storageKey, writeJson, type StashItem } from "./left-model";
import { announceDeviceChange, storage } from "./use-left";

/** Puts the piece at the caret and off the list; false when the editor refused it, and the piece then stays listed. */
export function restoreFromStash(editor: Editor, workId: string, item: StashItem, removal: "device" | "caller" = "device"): boolean {
  if (!restoreStashed(editor, item.text)) return false;
  afterRestore(editor, workId, item, removal);
  return true;
}

export function dragStash(editor: Editor, workId: string, item: StashItem, start: DragEvent, restored: () => void): void {
  dragToSheet(editor, "application/x-ductura-stash", item.id, start, (point) => {
    if (editor.isDestroyed || !editor.isEditable) return null;
    const at = placeUnder(editor.view, point);
    if (at === null || !editor.state.doc.resolve(at).parent.isTextblock) return null;
    // Another tab may already have restored or removed this item.
    const items = readJson(storage(), storageKey("stash", workId), parseStash, []);
    if (!items.some((entry) => entry.id === item.id && entry.text === item.text)) return null;
    return { at, tr: stashTransaction(editor, item.text, at) };
  }, () => {
    afterRestore(editor, workId, item);
    restored();
  });
}

function afterRestore(editor: Editor, workId: string, item: StashItem, removal: "device" | "caller" = "device"): void {
  // The panel rechecks the list after dispatch before removing the exact item. Do not write twice.
  if (removal === "device") list(workId, item, false);
  followStep(editor, (inWork) => list(workId, item, !inWork));
}

/** Writes the current list with or without the piece. Reads it first: the list can have changed since. */
function list(workId: string, item: StashItem, listed: boolean): void {
  const key = storageKey("stash", workId);
  const rest = stashRemove(readJson(storage(), key, parseStash, []), item.id);
  if (writeJson(storage(), key, listed ? [item, ...rest] : rest)) announceDeviceChange(key);
}

/** Tells when the editor's last undo step is taken back and when it is made again, for as long as either can happen. */
function followStep(editor: Editor, onChange: (inWork: boolean) => void): void {
  let was = undoDepth(editor.state);
  let step = was;
  let inWork = true;
  const follow = ({ transaction, appendedTransactions }: { transaction: Transaction; appendedTransactions: Transaction[] }) => {
    const before = was;
    was = undoDepth(editor.state);
    if ([transaction, ...appendedTransactions].some(isHistoryTransaction)) {
      if (was >= step === inWork) return;
      inWork = !inWork;
      onChange(inWork);
      return;
    }
    // A long history lets go of its oldest steps when a new one comes; the followed step is then nearer to its start.
    if (was < before) step -= before + 1 - was;
    // The step can no longer be undone, or no longer be made again.
    if (step <= 0 || (!inWork && redoDepth(editor.state) === 0)) editor.off("transaction", follow);
  };
  editor.on("transaction", follow);
}
