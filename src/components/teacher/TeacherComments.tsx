"use client";

/**
 * The comment list state of the teacher's live view and of the student's
 * "Kako vidi nastavnik" page (DAN-86 step 2c; route and RPCs: B-10, BACKEND
 * 4.11). Each thread is placed again against every new state of the text; a
 * place that cannot be found reliably stays in the list with a note, never at
 * a guessed place (attack 7). The list is the same `list_comments` the student
 * reads (PRODUCT §5 rule 5). The cards themselves are the shared Mentor
 * ThreadCard (host/editor/right/thread), drawn by the host panels.
 */

import { useCallback, useEffect, useRef, useState } from "react";

import { listComments, type CommentThread, type ListOutcome } from "@/client/comments";

import type { TextRange } from "./comment-place";
import { watchReviewUpdates } from "../review-updates";

/** `pending`: no text shown yet, so the place is not looked for and not called lost. */
export type PlacedThread = { thread: CommentThread; range: TextRange | null; pending: boolean };

export function useComments(documentId: string, current: () => boolean, active: boolean) {
  const [outcome, setOutcome] = useState<(ListOutcome & { stale?: boolean }) | null>(null);
  const reader = useRef<ReturnType<typeof watchReviewUpdates> | null>(null);
  const load = useCallback(() => reader.current?.refresh(), []);
  // Drop the previous work and its threads in the same render, before starting another reader.
  const key = active ? documentId : null;
  const [shown, setShown] = useState(key);
  if (shown !== key) { setShown(key); setOutcome(null); }
  useEffect(() => {
    if (!active) return;
    const subscription = watchReviewUpdates({
      current,
      read: (valid) => listComments(documentId, valid),
      receive: (result) => setOutcome((previous) => {
        // A temporary outage must not unmount the forms holding unsent replies and suggestions.
        if (previous?.kind === "ok" && result.kind === "unavailable") return { ...previous, stale: true };
        if (previous?.kind === "ok" && !previous.stale && result.kind === "ok"
          && JSON.stringify(previous.threads) === JSON.stringify(result.threads)) return previous;
        return result;
      }),
    });
    reader.current = subscription;
    return () => { subscription.stop(); reader.current = null; };
  }, [documentId, current, active]);
  return { outcome: active ? outcome : null, load };
}
