"use client";

import { createApi } from "../../../../../../src/client/api";
import { readTeacherCourses, type TeacherCoursesCall } from "../../../../../../src/components/index.ts";
import { useHost } from "../../context";
import { useTeacherRead, TeacherPage } from "../../pages";
import { readTeam } from "../../teacher/teaching-team/team-read";
import CourseCodesPage, { type CourseCodesPorts } from "./CourseCodesPage";
import { courseCodesMessages as t } from "./messages.hr";

/** The real ports: the same two routes N-01 asks, through createApi, made per call in the browser. */
const PORTS: CourseCodesPorts = {
  readTeam: (courseId) => readTeam(courseId),
  readCodeState: (courseId) => createApi()("institution.enrollment-code-state.get", { params: { courseId }, query: undefined, body: undefined })
    .catch(() => ({ ok: false, status: 0, code: "unexpected" }) as const),
};

/** "Kolegiji i kodovi za upis": teacher.courses.get for the list, so the same teacher and the same courses as /nastavnik. */
export default function CourseCodesRoot() {
  const { base } = useHost();
  const [read, retry] = useTeacherRead(base, async () => {
    const result = await readTeacherCourses(createApi() as unknown as TeacherCoursesCall);
    return result.kind === "ready" ? { kind: "ready", value: result.courses } : result;
  });
  return <TeacherPage align="start" title={t.title} lead={t.lead} loading={t.loading} read={read} retry={retry}
    unavailable={t.unavailable} retryLabel={t.retry} ready={(courses) => <CourseCodesPage courses={courses} ports={PORTS} />} />;
}
