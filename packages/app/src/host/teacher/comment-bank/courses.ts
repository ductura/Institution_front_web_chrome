// The courses a teacher can share a bank entry with (ARH-E7): the ones teacher.courses.get names, which are
// the ones they teach. Its own file, because port.ts names only the comment bank's operations.
import type { createApi } from "../../../../../../src/client/api.ts";

import type { ShareCoursesRead } from "./model";

export async function readShareCourses(call: ReturnType<typeof createApi>): Promise<ShareCoursesRead> {
  try {
    const answer = await call("teacher.courses.get", { params: undefined, query: undefined, body: undefined });
    if (!answer.ok) return { kind: "unavailable" };
    return { kind: "ready", courses: answer.body.courses.map((course) => ({ id: course.id, label: `${course.name} (${course.academicYear})` })) };
  } catch {
    return { kind: "unavailable" };
  }
}
