import { createApi } from "../../../../../../src/client/api";
import { readFastPath } from "../../../../../../src/components/teacher/fast-path/read";
import { shownText, type FastPathStudent } from "../../../../../../src/components/teacher/fast-path";
import { markChangesReviewed } from "../changes-since-review/port";

type Call = ReturnType<typeof createApi>;
export type Stamp = { revision: number; reviewedAt: string | null };
export type Check = Stamp | "stale" | "unavailable";

// Only the submitted revision can clear the teacher's queue. A live draft
// beyond that revision must never be treated as the submitted text.
export async function inspect(documentId: string, call: Call = createApi()): Promise<Check> {
  try {
    const result = await call("work.changes-since-review.get", { params: { documentId }, query: undefined, body: undefined });
    if (!result.ok) return "unavailable";
    const { currentRevision, reviewedRevision, reviewedAt, toRevision, fromRevision } = result.body;
    if (toRevision !== currentRevision) return "stale";
    return { revision: currentRevision, reviewedAt: reviewedRevision === currentRevision && fromRevision === toRevision ? reviewedAt ?? null : null };
  } catch { return "unavailable"; }
}

// The fast-path projection has no revision. Check the visible text again
// and name the shown revision in the write, so a newer one is not marked.
export async function confirmReview(assignmentId: string, visible: FastPathStudent, expected: number, live: () => boolean,
  load = readFastPath, check = inspect, mark = markChangesReviewed): Promise<Check> {
  const id = visible.documentId;
  const text = shownText(visible);
  if (!id || !text || visible.work !== "submitted") return "stale";
  try {
    const list = await load(assignmentId);
    if (!live() || list.kind !== "ok") return "unavailable";
    const fresh = list.students.find(s => s.id === visible.id && s.documentId === id);
    if (fresh?.work !== "submitted" || fresh.lastChangeAt !== visible.lastChangeAt ||
      JSON.stringify(shownText(fresh)) !== JSON.stringify(text)) return "stale";
    const current = await check(id);
    if (!live() || typeof current === "string") return current;
    if (expected !== current.revision) return "stale";
    if (current.reviewedAt) return current;
    const saved = await mark(id, expected);
    if (saved.kind !== "marked") return "unavailable";
    if (saved.reviewedRevision !== expected) return "stale";
    return { revision: expected, reviewedAt: saved.reviewedAt };
  } catch { return "unavailable"; }
}

export type PrivateNote = { id: string; createdAt: string; text: string };
export async function readNotes(documentId: string, call: Call = createApi()): Promise<readonly PrivateNote[] | null> {
  try {
    const result = await call("work.teacher-notes.get", { params: { documentId }, query: undefined, body: undefined });
    return result.ok ? result.body.notes : null;
  } catch { return null; }
}

export async function appendNote(documentId: string, text: string, call: Call = createApi()): Promise<PrivateNote | null> {
  try {
    const result = await call("work.teacher-notes.post", { params: { documentId }, query: undefined, body: { text, anchor: null } });
    return result.ok && result.status === 201 ? { ...result.body, text } : null;
  } catch { return null; }
}
