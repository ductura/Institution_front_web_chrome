"use client";

// The moments of a review that the record itself does not carry: comments and the student's declaration.
// Each names a revision of the work, so it stands at that revision's last change, the same way a submission
// does. Revision zero is an opening note, never a numbered change. No time-based guesses.
// The teacher's review also asks where every comment and reply stands, and which attempts carried a declaration
// (work.replay-moments.get). When that cannot be read, the review is the one without it.
import { useEffect, useMemo, useState } from "react";

import { createApi, type ApiResult } from "@/client/api";
import { listComments, type CommentThread } from "@/client/comments";
import type { ReplayPlayer } from "@/client/replay-record/replay-player";

import { commentRevisions } from "./review-anchors";
import type { Placed } from "./captioned";
import { readDeclaredRevision } from "./current-declaration";
import type { CurrentWork } from "./Essentials";
import { submissionSteps } from "./submissions";

type Record = Extract<ReplayPlayer, { ok: true }>;
type Moments = Extract<ApiResult<"work.replay-moments.get">, { ok: true }>["body"];
type Read = { threads: readonly CommentThread[]; revision: number | null; moments?: Moments | null };
const NOTHING: Read = { threads: [], revision: null };

export function placeEvents({ threads, revision, moments = null }: Read, record: Pick<Record, "entries" | "total">,
  pinned: number | null, shownOf: (step: number) => number): Placed {
  const stepOf = (of: number) => {
    const at = submissionSteps([{ kind: "submission", attempt: 1, submissionId: "", revision: of }], record, pinned).keys().next().value;
    return at === undefined ? undefined : shownOf(at);
  };
  // The route says where a comment stands; its author's role is read from the list of comments.
  const written = moments === null
    ? threads.flatMap(thread => thread.comments[0] ? [{ role: thread.comments[0].role, reply: false, at: thread.revision }] : [])
    : moments.comments.flatMap(({ threadId, commentId, revision: at }) => {
      const thread = threads.find(t => t.id === threadId);
      const position = thread?.comments.findIndex(c => c.id === commentId) ?? -1;
      return position < 0 ? [] : [{ role: thread!.comments[position]!.role, reply: position > 0, at }];
    });
  // Only an explicit zero for a published comment in the same list. A thread
  // without a revision alone says nothing about when its comments were made.
  const beforeFirst = moments?.comments.some(({ threadId, commentId, revision }) =>
    revision === 0 && threads.some(thread => thread.id === threadId && thread.revision === null &&
      thread.comments.some(c => c.id === commentId && c.deletedWindow === null && c.body !== null)));
  const comments = written.flatMap(({ role, reply, at }) => {
    const index = at === null ? undefined : stepOf(at);
    return index === undefined ? [] : [{ index, role, ...(reply && { reply }) }];
  });
  const declared = [...(moments?.declarations.map(d => d.revision) ?? []), ...(revision === null ? [] : [revision])];
  return { comments, ...(beforeFirst && { beforeFirst: true }), declarations: [...new Set(declared.flatMap(at => stepOf(at) ?? []))] };
}

/** Only the teacher's review asks; null for a server without the route, a refused or a failed read. */
async function readMoments(target: CurrentWork["target"], current: () => boolean): Promise<Moments | null> {
  if (target.role !== "teacher" || !current()) return null;
  try {
    const read = await createApi()("work.replay-moments.get", { params: { documentId: target.documentId }, query: undefined, body: undefined });
    return read.ok ? read.body : null;
  } catch {
    return null;
  }
}

/** Read when a review is first started; a read that fails adds no moment. */
export function useReviewEvents(wanted: boolean, work: CurrentWork | undefined, record: Record,
  pinned: number | null, shownOf: (step: number) => number): Placed & { discussed: readonly number[]; answered: boolean } {
  const [started, setStarted] = useState(false);
  const [loaded, setRead] = useState<{ record: Record; scope: string; read: Read } | null>(null);
  if (wanted && !started) setStarted(true);
  const scope = JSON.stringify([work?.target.role, work?.target.documentId,
    work?.target.role === "student" ? work.target.assignmentId : null, pinned]);
  useEffect(() => {
    setRead(null);
    if (!started || !work || !work.current()) return;
    let live = true;
    const { target, current } = work;
    const comments = listComments(target.documentId, current).then(result => result.kind === "ok" ? result.threads : [], () => []);
    void Promise.all([comments, readDeclaredRevision(target, current), readMoments(target, current)]).then(([threads, revision, moments]) => {
      if (live && current()) setRead({ record, scope, read: { threads, revision, moments } });
    });
    return () => { live = false; };
    // The page makes `work` anew on each render; bind each read to the role and replay it belongs to.
  }, [started, scope, record]);
  const read = loaded?.record === record && loaded.scope === scope && work?.current() ? loaded.read : NOTHING;
  const role = work?.target.role;
  return useMemo(() => ({
    ...placeEvents(read, record, pinned, shownOf),
    answered: read !== NOTHING,
    discussed: role ? commentRevisions(role, read.threads, read.moments?.comments) : [],
  }), [read, record, pinned, shownOf, role]);
}
