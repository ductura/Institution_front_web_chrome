import { createApi } from "../../../../../../src/client/api";
import { createTeachingTeam } from "../../../../../../src/client/teaching-team";

type TeamRead = Awaited<ReturnType<ReturnType<typeof createTeachingTeam>["read"]>>;

// SKP-9: the course list does not say who holds a course, so the teaching-team view is the only source of the
// caller's role. Two things are shared, nothing else:
//  - a read in flight (the card and the overview draw together and ask once);
//  - a 403 ("not on this course's team"), for FORBIDDEN_MS: it is an answer, not a failure, and asking again
//    only fills the console with 403s. It is short, so a member added to the team is seen soon, and it is
//    dropped at once by a signed-out answer. Signing in again is a full redirect, so a new page load starts empty.
// A view ("ready") is never kept: team, group and role changes show on the next draw.
export const FORBIDDEN_MS = 60_000;

const inFlight = new Map<string, Promise<TeamRead>>();
const forbidden = new Map<string, number>();

/** The caller's teaching-team view of one course. `now` is for tests. */
export function readTeam(courseId: string, call: ReturnType<typeof createApi> = createApi(), now: () => number = Date.now): Promise<TeamRead> {
  const until = forbidden.get(courseId);
  if (until !== undefined) {
    if (now() < until) return Promise.resolve({ kind: "forbidden" });
    forbidden.delete(courseId);
  }
  const known = inFlight.get(courseId);
  if (known) return known;
  const read = createTeachingTeam(courseId, call).read().catch((): TeamRead => ({ kind: "unavailable" }));
  inFlight.set(courseId, read);
  void read.then((answer) => {
    if (inFlight.get(courseId) === read) inFlight.delete(courseId);
    if (answer.kind === "forbidden") forbidden.set(courseId, now() + FORBIDDEN_MS);
    if (answer.kind === "signedOut") forgetTeamReads();
  });
  return read;
}

/** Forgets every remembered answer (a signed-out answer, and the tests). */
export function forgetTeamReads(): void {
  inFlight.clear();
  forbidden.clear();
}
