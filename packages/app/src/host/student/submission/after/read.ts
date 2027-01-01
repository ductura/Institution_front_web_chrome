// ED-PREDANO-STUDENT-WEB: what the student's submitted work shows, in its three states of the prototype
// (ductura/.github prototipovi/editor-student-predano): waiting, the teacher's conclusion, and rework asked for.
// Every part is read on its own; a part that could not be read is named in `unread`, never shown as empty.
// Only the student's own routes are read. The teacher's private notes, draft conclusion and reading progress have
// no route here, and the conclusion is copied field by field, so nothing else can reach the page (read.test.ts).
import { createApi, type ApiOptions } from "@/client/api";
import { listComments, type CommentThread } from "@/client/comments";
import { readRevisionDue, type RevisionDue } from "@/client/revision-due";
import type { Plan } from "../../../shared/revision-plan/SharedPlan";
import { readPublished, type Published } from "../../rubric/published";
import { readStudentHistory, type StudentHistory } from "../history/contract";

export type Submitted = { readonly submissionId: string; readonly documentId: string; readonly revision: number; readonly at: string };
export type Conclusion = { readonly text: string; readonly publishedAt: string };
export type Task = { readonly id: string; readonly text: string; readonly nodeId: string | null; readonly threadId: string | null };
export type Part = "history" | "published" | "conclusion" | "due" | "comments" | "plan";
export type Standing = "waiting" | "concluded" | "rework";

export type AfterSubmission = {
  readonly submitted: Submitted;
  /** The submissions that stand, oldest first; the last one is `submitted`. */
  readonly versions: readonly Submitted[];
  /** Null when the read that decides it failed: the page then says so instead of guessing. */
  readonly standing: Standing | null;
  /** The grade or the explanation published on this submission. */
  readonly published: Published | null;
  readonly conclusion: Conclusion | null;
  readonly due: RevisionDue | null;
  readonly threads: readonly CommentThread[];
  readonly tasks: readonly Task[];
  readonly unread: readonly Part[];
};
export type AfterSubmissionRead =
  | { readonly kind: "ready"; readonly work: AfterSubmission }
  /** `unconfirmed`: the last submission has no receipt yet, so an older one must not stand in for it. */
  | { readonly kind: "none" | "unconfirmed" | "signedOut" | "unavailable" };

type Entry = Omit<Submitted, "documentId"> & { readonly documentId: string | undefined };

/** Submissions that were not withdrawn, oldest first. */
function standingSubmissions(history: StudentHistory): Entry[] {
  const withdrawn = new Set(history.events.filter((e) => e.kind === "withdrawal").map((e) => e.submissionId));
  return history.events.flatMap((e) => e.kind === "submission" && !withdrawn.has(e.submissionId)
    ? [{ submissionId: e.submissionId, documentId: e.documentId, revision: e.revision, at: e.at }] : [])
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

/** A return or a conclusion older than the last submission belongs to an earlier round. */
export function standingOf(at: string, due: RevisionDue | null, conclusion: Conclusion | null): Standing {
  const after = (time: string) => Date.parse(time) >= Date.parse(at);
  if (due !== null && after(due.returnedAt)) return "rework";
  return conclusion !== null && after(conclusion.publishedAt) ? "concluded" : "waiting";
}

/** What is left to correct: the last plan of this submission, or without one the open required comments. */
export function tasksOf(plans: readonly Plan[], threads: readonly CommentThread[], revision: number): Task[] {
  const plan = plans.filter((p) => p.revision === revision).at(-1);
  if (plan) {
    return plan.items.filter((item) => {
      const last = item.steps.at(-1);
      return last === undefined || last.state === "returned";
    }).map((item) => ({ id: item.id, text: item.text, nodeId: item.nodeId, threadId: item.threadId ?? null }));
  }
  return threads.flatMap((t) => {
    const first = t.comments[0];
    return t.state !== "resolved" && t.kind === "must" && first?.role === "teacher" && first.body !== null
      ? [{ id: t.id, text: first.body, nodeId: t.anchor?.nodeId ?? null, threadId: t.id }] : [];
  });
}

type Got<T> = { readonly value: T } | "signedOut" | "unread";
type Api = ReturnType<typeof createApi>;

async function conclusionOf(call: Api, documentId: string): Promise<Got<Conclusion | null>> {
  try {
    const answer = await call("student.work-conclusion.get", { params: { documentId }, query: undefined, body: undefined });
    // 404: nothing is published yet.
    if (!answer.ok) return answer.status === 404 ? { value: null } : answer.status === 401 ? "signedOut" : "unread";
    const { text, publishedAt } = answer.body;
    return typeof text === "string" && !Number.isNaN(Date.parse(publishedAt)) ? { value: { text, publishedAt } } : "unread";
  } catch {
    return "unread";
  }
}

async function plansOf(call: Api, documentId: string): Promise<Got<readonly Plan[]>> {
  try {
    const answer = await call("work.revision-plans.get", { params: { documentId }, query: undefined, body: undefined });
    return answer.ok ? { value: answer.body.plans } : answer.status === 401 ? "signedOut" : "unread";
  } catch {
    return "unread";
  }
}

/** `receipt` is the signed receipt of the submission in force: with it the work opens even when the earlier submissions cannot be read. */
export async function readAfterSubmission(assignmentId: string, options: ApiOptions = {}, receipt?: Submitted): Promise<AfterSubmissionRead> {
  const call = createApi(options);
  const history = await readStudentHistory(call, assignmentId);
  if (history.kind === "session-expired") return { kind: "signedOut" };
  if (history.kind !== "ready" && receipt === undefined) return { kind: "unavailable" };
  const listed = history.kind === "ready" ? standingSubmissions(history.history) : [];
  // The signed receipt confirms its submission also when the history does not list it (yet).
  const entries: Entry[] = receipt === undefined ? listed : [...listed.filter((e) => e.submissionId !== receipt.submissionId && e.documentId !== undefined), receipt];
  if (entries.length === 0) return { kind: "none" };
  if (entries.at(-1)!.documentId === undefined) return { kind: "unconfirmed" };
  const versions = entries.filter((e): e is Submitted => e.documentId !== undefined);
  const submitted = versions.at(-1)!;
  const { documentId } = submitted;
  const [published, conclusion, due, comments, plans] = await Promise.all([
    readPublished(call, documentId, submitted.at),
    conclusionOf(call, documentId),
    readRevisionDue(documentId, call),
    listComments(documentId, undefined, options),
    plansOf(call, documentId),
  ]);
  if ([conclusion, plans].includes("signedOut") || published.kind === "signedOut" || due.kind === "signedOut" || comments.kind === "signedOut") return { kind: "signedOut" };

  const unread: Part[] = history.kind === "ready" ? [] : ["history"];
  const shown = published.kind === "ready" ? published.published : (unread.push("published"), null);
  const letter = typeof conclusion === "object" ? conclusion.value : (unread.push("conclusion"), null);
  const returned = due.kind === "ready" ? due.returned : (unread.push("due"), null);
  const threads = comments.kind === "ok" ? comments.threads : (unread.push("comments"), []);
  const planned = typeof plans === "object" ? plans.value : (unread.push("plan"), []);
  const standing = standingOf(submitted.at, returned, letter);
  // A return outranks the conclusion, so an unread return leaves the state open; an unread conclusion matters only without a return.
  const known = standing === "rework" || !(unread.includes("due") || unread.includes("conclusion"));
  return {
    kind: "ready",
    work: {
      submitted, versions, standing: known ? standing : null, published: shown,
      conclusion: standing === "concluded" ? letter : null,
      due: standing === "rework" ? returned : null,
      threads,
      // Without the plan the required comments could leave out or repeat what the teacher asked for.
      tasks: standing === "rework" && !unread.includes("plan") ? tasksOf(planned, threads, submitted.revision) : [],
      unread,
    },
  };
}
