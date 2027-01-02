// LM-P1-WEB (LEKTA-MOTOR P1): "Nastavi pisati u Ducturi". The student has a Lekta report of a .docx and carries the
// same file into an assignment. evidence.open selects the version before the metadata read. The file goes through
// the ordinary file import: work.imports.post, then work.imports.confirm.post after the preview; the editor then opens
// on it. Nothing here checks or repairs the text: the editor runs Lekta's own checks on the imported work, so the
// findings are the same engine's. Everything goes through the contract client; a refusal is a state of its own.
import { saveWordComments } from "../../editor/comments/word-comments-store";
import type { createApi } from "../../../../../../src/client/api";
import { confirmImport, previewImport, type ImportRefusalReason } from "../../../../../../src/client/import";
import { startTextWorkCall } from "../../../../../../src/client/start-text-work";
import { startWork } from "../../../../../../src/client/student-work";

type Api = ReturnType<typeof createApi>;
const SIGNED_OUT: ReadonlySet<string> = new Set(["unauthorized", "session_expired"]);

/** At most this many assignments are offered at once; the rest is counted, never silently dropped. */
export const SHOWN_ASSIGNMENTS = 50;

export type Target = { assignmentId: string; title: string; courseName: string; dueAt: string };
export type Targets =
  | { kind: "ok"; targets: Target[]; total: number }
  | { kind: "empty" | "signedOut" | "unavailable" };

/**
 * The assignments the file can continue in: open to the student and with no work yet, because the import adds text
 * at the end of a work and must never be put under what the student has already written (or already submitted).
 */
export async function readTargets(call: Api): Promise<Targets> {
  try {
    const result = await call("student.my-assignments.get", { params: undefined, query: undefined, body: undefined });
    if (!result.ok) return SIGNED_OUT.has(result.code) || result.status === 401 ? { kind: "signedOut" } : { kind: "unavailable" };
    const all = result.body.assignments.filter((a) => a.workState === "not_started")
      .map((a): Target => ({ assignmentId: a.assignmentId, title: a.title, courseName: a.courseName, dueAt: a.dueAt }))
      .sort((a, b) => a.dueAt.localeCompare(b.dueAt) || a.title.localeCompare(b.title, "hr"));
    return all.length === 0 ? { kind: "empty" } : { kind: "ok", targets: all.slice(0, SHOWN_ASSIGNMENTS), total: all.length };
  } catch {
    return { kind: "unavailable" };
  }
}

export type Continued =
  | { kind: "continued"; workId: string; assignmentId: string; words: number; comments?: "saved" | "notSaved" }
  | { kind: "refused"; reason: ImportRefusalReason }
  | { kind: "signedOut" | "notAllowed" | "denied" | "noticeFirst" | "expired" | "changed" | "unavailable" };

export type Steps = {
  start: (assignmentId: string) => ReturnType<typeof startWork>;
};

/**
 * Starts the work of the chosen assignment, previews the file and confirms it. The student asked for exactly this
 * by pressing the button and has read the Lekta report of the same text. A work that could not take the text is
 * reported, never opened as if it had it.
 */
export async function continueInDuctura(
  file: File, assignmentId: string, call: Api, steps: Steps = { start: (id) => startWork(startTextWorkCall(), id) },
): Promise<Continued> {
  const started = await steps.start(assignmentId);
  if (started.kind === "bez-pristupa") return started.access === "denied" ? { kind: "denied" } : { kind: "signedOut" };
  if (started.kind === "nije-pronaden") return { kind: "denied" };
  if (started.kind === "prvo-obavijest") return { kind: "noticeFirst" };
  if (started.kind !== "zapocet") return { kind: "unavailable" };
  const { workId } = started.work;
  const preview = await previewImport(workId, file, call);
  if (preview.kind === "refused") return { kind: "refused", reason: preview.reason };
  if (preview.kind !== "preview") return preview;
  const confirmed = await confirmImport(workId, preview.preview, call);
  if (confirmed.kind !== "confirmed") return confirmed;
  // Without node ids a comment finds its place by its quote. A failed save is said, never dropped.
  const kept = saveWordComments(workId, preview.preview, []);
  const comments = !kept ? "notSaved" : preview.preview.comments?.length ? "saved" : undefined;
  return { kind: "continued", workId, assignmentId: started.work.assignmentId, words: preview.preview.words, ...(comments && { comments }) };
}

/** The route of the editor of the assignment, under the app's base (the page turns it into an address). */
export const editorRoute = (assignmentId: string): string => `/student/radni-prostor/${assignmentId}`;
