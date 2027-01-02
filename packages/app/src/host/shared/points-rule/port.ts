// OC-9, OC-45: the points routes, through the shared client only. A server without them answers 404: nothing is shown.
import type { ApiResult, createApi } from "@/client/api";

export type Call = ReturnType<typeof createApi>;
type Body<Id extends "teacher.assignment-points-rule.get" | "teacher.work-points.get"> = Extract<ApiResult<Id>, { ok: true }>["body"];
export type Settings = Body<"teacher.assignment-points-rule.get">;
export type Deduction = NonNullable<Settings["lateDeduction"]>;
export type WorkPoints = Body<"teacher.work-points.get">;

const input = <P>(params: P) => ({ params, query: undefined, body: undefined });

/** null: the server has no such route, refuses, or gave no answer. */
export async function readSettings(call: Call, assignmentId: string): Promise<Settings | null> {
  try {
    const r = await call("teacher.assignment-points-rule.get", input({ assignmentId }));
    return r.ok && typeof r.body?.sumPoints === "boolean" ? r.body : null;
  } catch {
    return null;
  }
}

export async function saveSettings(call: Call, assignmentId: string, body: Pick<Settings, "sumPoints" | "lateDeduction">): Promise<Settings | "signedOut" | null> {
  try {
    const r = await call("teacher.assignment-points-rule.put", { params: { assignmentId }, query: undefined, body });
    return r.ok ? r.body : r.status === 401 ? "signedOut" : null;
  } catch {
    return null;
  }
}

export async function readWorkPoints(call: Call, documentId: string): Promise<WorkPoints | null> {
  try {
    const r = await call("teacher.work-points.get", input({ documentId }));
    return r.ok && r.body?.late !== undefined ? r.body : null;
  } catch {
    return null;
  }
}

/** Said after level marks are saved, so the sum beside the grade is read again. */
export const MARKS_SAVED = "ductura:marks-saved";
