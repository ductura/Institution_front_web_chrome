import { createApi } from "@/client/api";
import type { SessionMark } from "@/client/session-marks";
import { journalScopeOf, sessionTagOf } from "@/components/editor/EditorPage.scope";
import { readTeacherCourses } from "@/components/teacher/teacher-courses-read";

export const readCopyCourses = () => readTeacherCourses(createApi());

export type CopySession = { scope: string; mark: SessionMark };
export type CopySessionRead = { kind: "ready"; session: CopySession } | { kind: "signedOut" | "unavailable" };

export async function readCopySession(transport = createApi()): Promise<CopySessionRead> {
  const at = Date.now();
  const reply = await transport("profile.me.get", { params: undefined, query: undefined, body: undefined }).catch(() => null);
  if (!reply?.ok) {
    return { kind: reply?.status === 401 || reply?.code === "session_expired" ? "signedOut" : "unavailable" };
  }
  const scope = journalScopeOf(reply.body);
  const tag = sessionTagOf(reply.body);
  return scope === null || tag === null ? { kind: "unavailable" } : { kind: "ready", session: { scope, mark: { tag, at } } };
}

export type CopyDraft = { readonly requestKey: string; readonly targetCourseId: string; readonly shiftDays: number };
export type CopyPair = { readonly sourceId: string; readonly id: string };
export type CopyResult =
  | { kind: "copied"; copies: readonly CopyPair[] }
  | { kind: "signedOut" | "forbidden" | "missing" | "conflict" | "invalid" | "unconfirmed" };

export async function copyCourseAssignments(
  courseId: string, body: CopyDraft, transport = createApi(),
): Promise<CopyResult> {
  const reply = await transport("teacher.course-assignments-copy.post", {
    params: { courseId }, query: undefined, body,
  }).catch(() => null);
  if (reply?.ok) return { kind: "copied", copies: reply.body.copies };
  if (reply?.code === "session_expired") return { kind: "signedOut" };
  switch (reply?.status) {
    case 401: return { kind: "signedOut" };
    case 403: return { kind: "forbidden" };
    case 404: return { kind: "missing" };
    case 409: return { kind: "conflict" };
    case 422: return { kind: "invalid" };
    default: return { kind: "unconfirmed" };
  }
}

export const courseCopyPort = { read: readCopyCourses, session: readCopySession, copy: copyCourseAssignments };
export type CourseCopyPort = Pick<typeof courseCopyPort, "read" | "session" | "copy">;
