"use client";

// The moments of a review that the record itself does not carry: comments and the student's declaration.
// Each names a revision of the work, so it stands at that revision's last change, the same way a submission
// does. Nothing is placed by time, and what names no revision or cannot be placed is left out.
import { useEffect, useMemo, useState } from "react";

import { listComments, type CommentThread } from "@/client/comments";
import type { ReplayPlayer } from "@/client/replay-record/replay-player";

import type { Placed } from "./captioned";
import { readDeclaredRevision } from "./current-declaration";
import type { CurrentWork } from "./Essentials";
import { submissionSteps } from "./submissions";

type Record = Extract<ReplayPlayer, { ok: true }>;
type Read = { threads: readonly CommentThread[]; revision: number | null };
const NOTHING: Read = { threads: [], revision: null };

export function placeEvents({ threads, revision }: Read, record: Pick<Record, "entries" | "total">,
  pinned: number | null, shownOf: (step: number) => number): Placed {
  const stepOf = (of: number) => {
    const at = submissionSteps([{ kind: "submission", attempt: 1, submissionId: "", revision: of }], record, pinned).keys().next().value;
    return at === undefined ? undefined : shownOf(at);
  };
  const comments = threads.flatMap(thread => {
    const role = thread.comments[0]?.role;
    const index = thread.revision === null ? undefined : stepOf(thread.revision);
    return role && index !== undefined ? [{ index, role }] : [];
  });
  return { comments, declaration: revision === null ? undefined : stepOf(revision) };
}

/** Read when a review is first started; a read that fails adds no moment. */
export function useReviewEvents(wanted: boolean, work: CurrentWork | undefined, record: Record,
  pinned: number | null, shownOf: (step: number) => number): Placed {
  const [started, setStarted] = useState(false);
  const [read, setRead] = useState(NOTHING);
  if (wanted && !started) setStarted(true);
  const documentId = work?.target.documentId;
  useEffect(() => {
    setRead(NOTHING);
    if (!started || !work || !work.current()) return;
    let live = true;
    const { target, current } = work;
    const comments = listComments(target.documentId, current).then(result => result.kind === "ok" ? result.threads : [], () => []);
    void Promise.all([comments, readDeclaredRevision(target, current)]).then(([threads, revision]) => {
      if (live && current()) setRead({ threads, revision });
    });
    return () => { live = false; };
    // The page makes `work` anew on each render; the document is what names it.
  }, [started, documentId]);
  return useMemo(() => placeEvents(read, record, pinned, shownOf), [read, record, pinned, shownOf]);
}
