import { createApi } from "@/client/api";
import { createDeclarationSession, readStudentState, readTeacherDeclarationState } from "@/client/declaration";

export type DeclarationTarget =
  | { role: "student"; assignmentId: string; documentId: string }
  | { role: "teacher"; documentId: string };

type Status = { use: "used" | "unused"; recorded: number | null } | "pending" | "unavailable" | "signedOut" | "withheld";
type Transfer = { readonly aiTransferId: string };

// The client's validated response describes the current bound declaration.
// Count only distinct bound transfers. Neither counts nor omissions reveal decisions.
function declared(use: unknown, recorded: readonly Transfer[], unbound?: readonly Transfer[]): Status {
  if (use !== "used" && use !== "not_used") return "unavailable";
  const ids = new Set(recorded.map(item => item.aiTransferId));
  const ambiguous = ids.size !== recorded.length || unbound?.some(item => ids.has(item.aiTransferId));
  return { use: use === "used" ? "used" : "unused", recorded: ambiguous ? null : ids.size };
}

// Current submission only. Neither route identifies a historical attempt.
// Do not look at conversations, tools or recorded transfers to infer a declaration.
export async function readCurrentDeclaration(target: DeclarationTarget, current: () => boolean): Promise<Status> {
  if (!current()) return "signedOut";
  const { documentId } = target;
  if (!documentId.trim()) return "unavailable";
  try {
    const call = createApi();
    if (target.role === "student") {
      const { assignmentId } = target;
      if (!assignmentId.trim()) return "unavailable";
      const result = await readStudentState(call, createDeclarationSession(), assignmentId);
      if (!current()) return "signedOut";
      if (result.kind !== "ok") return result.kind;
      const { state, submitted, payload, currentRevision, declarationSha256 } = result.state;
      if (state === "none" && !payload) return "pending";
      if (!submitted || state !== "bound" || !payload || !declarationSha256 || payload.documentId !== documentId ||
          payload.assignmentId !== assignmentId || payload.revision !== currentRevision) return "unavailable";
      return declared(payload.ai.use, payload.ai.recorded);
    }
    const work = await call("teacher.work.get", { params: { documentId }, query: undefined, body: undefined });
    if (!current() || work.status === 401) return "signedOut";
    if (!work.ok || work.body.documentId !== documentId) return "unavailable";
    const { state, assignmentId, studentId } = work.body;
    if (state !== "predano" && state !== "nakon_roka") return "unavailable";
    const result = await readTeacherDeclarationState(call, { assignmentId, studentId }, current);
    if (!current()) return "signedOut";
    if (result.kind !== "ok") return result.kind;
    const body = result.body;
    if (body.state === "none") return "pending";
    if (body.payload.assignmentId !== assignmentId) return "unavailable";
    if (body.state === "withheld") return "withheld";
    if (body.payload.documentId !== documentId || body.payload.principalId !== studentId) return "unavailable";
    return declared(body.payload.ai.use, body.payload.ai.recorded, body.ai?.unbound);
  } catch {
    return current() ? "unavailable" : "signedOut";
  }
}

/** The revision a confirmed declaration of the current submission is bound to; null when none can be read. */
export async function readDeclaredRevision(target: DeclarationTarget, current: () => boolean): Promise<number | null> {
  const { documentId } = target;
  try {
    const call = createApi();
    if (target.role === "student") {
      const result = await readStudentState(call, createDeclarationSession(), target.assignmentId);
      if (result.kind !== "ok") return null;
      const { state, submitted, payload } = result.state;
      return submitted && state === "bound" && payload?.documentId === documentId ? payload.revision : null;
    }
    const work = await call("teacher.work.get", { params: { documentId }, query: undefined, body: undefined });
    if (!work.ok || work.body.documentId !== documentId) return null;
    const { state, assignmentId, studentId } = work.body;
    if (state !== "predano" && state !== "nakon_roka") return null;
    const result = await readTeacherDeclarationState(call, { assignmentId, studentId }, current);
    if (result.kind !== "ok" || result.body.state !== "bound") return null;
    const { payload } = result.body;
    return payload.documentId === documentId && payload.assignmentId === assignmentId ? payload.revision : null;
  } catch {
    return null;
  }
}
