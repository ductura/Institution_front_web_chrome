import { expect, it } from "vitest";
import { frameSource } from "./frame-source";

const id = "21111111-1111-4111-8111-111111111111";
const statuses = [0, "rejected", 200, 401, 403, 404, 503] as const;
type Status = typeof statuses[number];

function answer<T>(status: Status, body: T) {
  if (status === 200) return { ok: true, status, body, headers: {} } as const;
  if (status === "rejected") return { ok: false, status: 0, code: "client_rejected" } as const;
  return { ok: false, status, code: "unexpected" } as const;
}

// Rows are course responses and columns are mentor responses in statuses order.
// Only a missing optional mentor endpoint (404) permits a courses-only success.
const combined: Record<Status, number[]> = {
  0:        [  0,   0,   0, 401, 403,   0,   0],
  rejected: [  0,   0,   0, 401, 403,   0,   0],
  200:      [  0,   0, 200, 401, 403, 200, 503],
  401:      [401, 401, 401, 401, 401, 401, 401],
  403:      [403, 403, 403, 401, 403, 403, 403],
  404:      [404, 404, 404, 401, 403, 404, 404],
  503:      [503, 503, 503, 401, 403, 503, 503],
};

const cases = statuses.flatMap(courses => statuses.flatMap((mentor, column) =>
  statuses.map(work => ({ courses, mentor, work, expected: combined[courses][column] })),
));

it.each(cases)("courses $courses, mentor $mentor, work $work", ({ courses, mentor, work, expected }) => {
  const result = frameSource(id,
    answer(courses, { courses: [] }),
    answer(mentor, { assignments: [{
      id, title: "Rad", dueAt: "2099-12-01T10:00:00Z", noticeFirst: true, mentorshipId: "m1",
      workType: "master_thesis" as const, mentor: null, extendedDueAt: null,
    }] }),
    answer(work, { assignments: [{ assignmentId: id, workState: "submitted" as const }] }),
  );
  expect(result.assignments.status).toBe(expected);
  expect(result.assignments.ok).toBe(expected === 200);
  expect(result.offline).toBe(courses === 0 && mentor === 0 && work === 0);
  expect(result.notice).toBe(mentor === 200);
  expect(result.submitted).toBe(work === 200);
});
