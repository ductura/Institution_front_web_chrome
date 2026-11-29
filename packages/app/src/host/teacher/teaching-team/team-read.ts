import { createApi } from "../../../../../../src/client/api";
import { createTeachingTeam } from "../../../../../../src/client/teaching-team";

type TeamRead = Awaited<ReturnType<ReturnType<typeof createTeachingTeam>["read"]>>;

// SKP-9: the course list does not say who holds a course, so the teaching-team view is the only source of the
// caller's role. One read per course is shared by every page of the host, and a 403 ("not on this course's
// team") is remembered: it is an answer, not a failure, and asking again only fills the console with 403s.
// A transient failure (signed out, unavailable, invalid) is not remembered, so the next draw asks again.
const reads = new Map<string, Promise<TeamRead>>();

/** The caller's teaching-team view of one course, asked at most once while the answer is a view or a 403. */
export function readTeam(courseId: string, call: ReturnType<typeof createApi> = createApi()): Promise<TeamRead> {
  const known = reads.get(courseId);
  if (known) return known;
  const read = createTeachingTeam(courseId, call).read().catch((): TeamRead => ({ kind: "unavailable" }));
  reads.set(courseId, read);
  void read.then((answer) => {
    if (answer.kind !== "ready" && answer.kind !== "forbidden" && reads.get(courseId) === read) reads.delete(courseId);
  });
  return read;
}

/** Forgets every remembered answer (a sign-out, and the tests). */
export function forgetTeamReads(): void {
  reads.clear();
}
