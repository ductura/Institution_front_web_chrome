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
async function inTime<T>(run: () => Promise<T>, late: T, waitMs = TEAM_WAIT_MS): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const wait = new Promise<T>((resolve) => { timer = setTimeout(() => resolve(late), waitMs); });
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

/** How long an opening work may wait for the team's document, and only once the work is known to be the team's. */
export const DOCUMENT_WAIT_MS = 1_000;

/**
 * Whether the student is in a team with a shared document that nobody has opened yet (`student.work-team-document.get`
 * answers "none"). The reads start at once, next to the page's own; the returned question never holds a work that is not
 * known to be the team's, unless the server already refused to open it (`refused`). Without an answer in time the work opens as before and the server decides.
 */
export function readTeamStart(assignmentId: string, call: ReturnType<typeof createApi> = createApi()): (refused?: boolean) => Promise<boolean> {
  let teamKnown = false;
  const notStarted = (async () => {
    const team = await readTeam(call, assignmentId);
    if (team.kind !== "ok" || team.view.state !== "member" || team.view.documentMode !== "shared_document") return false;
    teamKnown = true;
    const document = await readTeamDocument(call, assignmentId);
    return document.kind === "ok" && document.view.state === "none";
  })().catch(() => false);
  return (refused = false) => teamKnown || refused ? inTime(() => notStarted, false, DOCUMENT_WAIT_MS) : Promise.resolve(false);
}
