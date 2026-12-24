import { messagesHr as t } from "@/lib/i18n/messages.hr";

import { courseMotif } from "./course-motif";
import type { NoticeCourse as Course } from "./notice-course";
import styles from "./AssignmentNotice.module.css";

/** The eyebrow of S03_upute.png: "Kolegij", the course name and its motif. */
export function CourseEyebrow({ course }: { course: Course | null }) {
  if (course === null) return null;
  return (
    <div className={styles.course} data-motif={courseMotif(course.id)}>
      <p className={styles.eyebrow}>{t.student.courseEyebrow}</p>
      <p className={styles.courseName}>{course.name}</p>
    </div>
  );
}
