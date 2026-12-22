import { createApi } from "@/client/api";
import { readTeam, readTeamDocument, type TeamRead } from "../work-team/read";

/** What must be on the screen before the student starts: the work is the team's, it may be the team's, or nothing. */
export type SharedWork = "shared" | "unknown" | "no";

/** A read that never answers must not hold the start forever: after this long the answer is "unknown". */
export const TEAM_WAIT_MS = 5_000;

/**
 * The team's document from the existing `student.work-team.get` (work-team-v1: `documentMode` and `documentNotice`, for a
 * student with and without a team). A read that failed is never "no". Signed out is "no" here: the start itself says so.
 */
export function sharedWork(read: TeamRead): SharedWork {
  if (read.kind === "unavailable") return "unknown";
  if (read.kind !== "ok" || read.view.state === "disabled") return "no";
  const { documentMode, documentNotice } = read.view;
  return documentMode === "shared_document" || documentNotice !== undefined ? "shared" : "no";
}

/** The answer of `run`, or `late` when it throws or does not come in time. */
async function inTime<T>(run: () => Promise<T>, late: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const wait = new Promise<T>((resolve) => { timer = setTimeout(() => resolve(late), TEAM_WAIT_MS); });
  try {
    return await Promise.race([run(), wait]);
  } catch {
    return late;
  } finally {
    clearTimeout(timer);
  }
}

export function readSharedWork(assignmentId: string, read: (id: string) => Promise<TeamRead> = (id) => readTeam(createApi(), id)): Promise<SharedWork> {
  return inTime(() => read(assignmentId).then(sharedWork), "unknown");
}

/**
 * Whether the student is in a team with a shared document that nobody has opened yet (`student.work-team-document.get`
 * answers "none"). Only the server's own answer says so: after a failed or late read the student's work opens as before.
 */
export function teamWorkNotStarted(assignmentId: string, call: ReturnType<typeof createApi> = createApi()): Promise<boolean> {
  return inTime(async () => {
    const team = await readTeam(call, assignmentId);
    if (team.kind !== "ok" || team.view.state !== "member" || team.view.documentMode !== "shared_document") return false;
    const document = await readTeamDocument(call, assignmentId);
    return document.kind === "ok" && document.view.state === "none";
  }, false);
}
