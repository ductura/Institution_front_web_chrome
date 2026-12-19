"use client";

import { Card, LinkArrow } from "@ductura/ui";

import { createApi } from "@/client/api";
import { readTeacherCourses } from "@/components/teacher/teacher-courses-read";
import { assignmentSetupHr, messagesHr } from "@/lib/i18n/messages.hr";

import { CourseChoice } from "./CourseChoice";
import AssignmentForm from "../assignment-form/AssignmentForm";

import { AssignmentPage, useAssignmentRead } from "./page-state";

const path = "/nastavnik/zadatak/novi";
const t = messagesHr.teacher.existingCourse;

export default function NewAssignmentPage({ courseId }: { courseId?: string | string[] }) {
  const [read, retry] = useAssignmentRead(path, async () => {
    const courses = await readTeacherCourses(createApi());
    return courses.kind === "ready" ? { kind: "ready", value: courses.courses } : courses;
  });

  return (
    <AssignmentPage title={t.title} read={read} retry={retry} unavailable={t.unavailable}>
      {(courses, href) => {
        if (courseId !== undefined) {
          const selected = typeof courseId === "string" && courses.find((course) => course.id.toLowerCase() === courseId.toLowerCase());
          return selected ? <AssignmentForm key={selected.id} course={selected} cancelHref={href("/nastavnik/moji-kolegiji")} /> : (
            <Card title={t.title}>
              <p role="alert">{t.missing}</p>
              <p><a href={href(path)}>{assignmentSetupHr.choose}<LinkArrow /></a></p>
            </Card>
          );
        }
        if (courses.length === 0) return <Card title={t.title}><p role="status">{messagesHr.teacherCourseCodes.emptyNext}</p></Card>;
        return <CourseChoice courses={courses} href={href} />;
      }}
    </AssignmentPage>
  );
}
