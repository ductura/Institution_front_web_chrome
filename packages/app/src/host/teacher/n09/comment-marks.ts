// R-74: one switch for comment marks, in the change overview and on the sheet.
import { useSyncExternalStore } from "react";

/** Kept for this visit of the browser tab, so a closed and reopened replay shows what was chosen. */
// Under the replay position's prefix, so that sign-out removes it with the rest of the visit.
const COMMENTS_HIDDEN = "ductura.replay.step.comment-marks-hidden";
const stored = () => { try { return sessionStorage.getItem(COMMENTS_HIDDEN); } catch { return null; } };
// Holds the choice where the browser refuses storage.
let refused: boolean | null = null;
const watchers = new Set<() => void>();
const watch = (watcher: () => void) => { watchers.add(watcher); return () => { watchers.delete(watcher); }; };
const shown = () => refused ?? stored() !== "1";

export function showCommentMarks(show: boolean) {
  refused = null;
  try {
    if (show) sessionStorage.removeItem(COMMENTS_HIDDEN);
    else sessionStorage.setItem(COMMENTS_HIDDEN, "1");
  } catch { refused = show; }
  watchers.forEach(watcher => watcher());
}

export const useCommentMarks = () => useSyncExternalStore(watch, shown, () => true);
