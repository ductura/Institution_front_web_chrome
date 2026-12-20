"use client";

import { useRouter } from "next/navigation";
import type { TeacherCourse } from "../../../../../../src/components/teacher/teacher-courses-read";
import { coursePagePath } from "./model";
import styles from "./AssignmentCards.module.css";

export function CoursePicker({ courses, current }: { courses: readonly TeacherCourse[]; current: string }) {
  const router = useRouter();
  if (courses.length < 2) return null;
  return <select className={styles.picker} aria-label="Odaberi kolegij" value={current}
    onChange={event => router.push(coursePagePath(event.currentTarget.value))}>
    {courses.map(course => <option key={course.id} value={course.id}>{course.name} ({course.academicYear})</option>)}
  </select>;
}
