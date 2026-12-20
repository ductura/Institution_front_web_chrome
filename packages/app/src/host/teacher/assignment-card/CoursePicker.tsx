"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { TeacherCourse } from "../../../../../../src/components/teacher/teacher-courses-read";
import { coursePagePath } from "./model";
import styles from "./AssignmentCards.module.css";
import layout from "./CoursePicker.module.css";

type PickerProps = { courses: readonly TeacherCourse[]; current: string };

export function CoursePicker(props: PickerProps) {
  if (props.courses.length < 2) return null;
  return <CourseChoice key={props.current} {...props} />;
}

function CourseChoice({ courses, current }: PickerProps) {
  const router = useRouter();
  const [choice, setChoice] = useState(current);
  const selected = courses.some(course => course.id === choice) ? choice : current;

  return <div className={layout.row}>
    <select className={styles.picker} aria-label="Odaberi kolegij" value={selected}
      onChange={event => setChoice(event.currentTarget.value)}>
      {courses.map(course => <option key={course.id} value={course.id}>{course.name} ({course.academicYear})</option>)}
    </select>
    <button className="btn secondary" type="button" aria-label="Otvori kolegij" disabled={selected === current}
      onClick={() => router.push(coursePagePath(selected))}>Otvori</button>
  </div>;
}
