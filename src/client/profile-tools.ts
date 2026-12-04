/**
 * The tools an assignment's profile allows (formula, code, chem), from the contract
 * (migration-contracts.generated.json):
 * - student.assignment-profile-tools.get: what the student's editor reads;
 * - teacher.assignment-profile-tools.get / .put: what the teacher reads and sets.
 * A foreign or missing assignment answers 404 (`not_found`); no answer is `unavailable`.
 */

import { createApi, type ApiResult } from "./api";

export type ProfileTool = "formula" | "code" | "chem";
export const PROFILE_TOOLS: readonly ProfileTool[] = ["formula", "code", "chem"];

export type ProfileToolsFailure = "signedOut" | "forbidden" | "not_found" | "invalid" | "unavailable";
export type StudentToolsRead = { readonly ok: true; readonly tools: readonly ProfileTool[] } | { readonly ok: false; readonly reason: ProfileToolsFailure };
export type TeacherToolsRead =
  | { readonly ok: true; readonly tools: readonly ProfileTool[]; readonly changedAt: string | null }
  | { readonly ok: false; readonly reason: ProfileToolsFailure };

type Options = { readonly call?: ReturnType<typeof createApi> };

function reasonOf(status: number): ProfileToolsFailure {
  if (status === 401) return "signedOut";
  if (status === 403) return "forbidden";
  if (status === 404) return "not_found";
  if (status === 400 || status === 422) return "invalid";
  return "unavailable";
}

/** The tools only from the known three, each once, in the contract's order. */
function clean(tools: readonly string[]): readonly ProfileTool[] {
  return PROFILE_TOOLS.filter((tool) => tools.includes(tool));
}

export async function readStudentProfileTools(assignmentId: string, options: Options = {}): Promise<StudentToolsRead> {
  const call = options.call ?? createApi();
  try {
    const res: ApiResult<"student.assignment-profile-tools.get"> = await call("student.assignment-profile-tools.get", { params: { assignmentId }, query: undefined, body: undefined });
    return res.ok ? { ok: true, tools: clean(res.body.tools) } : { ok: false, reason: reasonOf(res.status) };
  } catch {
    return { ok: false, reason: "unavailable" };
  }
}

export async function readTeacherProfileTools(assignmentId: string, options: Options = {}): Promise<TeacherToolsRead> {
  const call = options.call ?? createApi();
  try {
    const res: ApiResult<"teacher.assignment-profile-tools.get"> = await call("teacher.assignment-profile-tools.get", { params: { assignmentId }, query: undefined, body: undefined });
    return res.ok ? { ok: true, tools: clean(res.body.tools), changedAt: res.body.changedAt } : { ok: false, reason: reasonOf(res.status) };
  } catch {
    return { ok: false, reason: "unavailable" };
  }
}

export async function saveTeacherProfileTools(assignmentId: string, tools: readonly ProfileTool[], options: Options = {}): Promise<TeacherToolsRead> {
  const call = options.call ?? createApi();
  try {
    const res: ApiResult<"teacher.assignment-profile-tools.put"> = await call("teacher.assignment-profile-tools.put", { params: { assignmentId }, query: undefined, body: { tools: [...clean(tools)] } });
    return res.ok ? { ok: true, tools: clean(res.body.tools), changedAt: res.body.changedAt } : { ok: false, reason: reasonOf(res.status) };
  } catch {
    return { ok: false, reason: "unavailable" };
  }
}
