"use client";

// STE-KOL-2: the student's star and own colour of one course (study-marks.ts). Never sent to the server.
import { coursePageText as t } from "./messages.hr";
import { COLOR_SLOTS, setColor, toggleStar, useStudyMarks } from "./study-marks";
import styles from "./CourseSections.module.css";

export function CourseMarks({ courseId }: { courseId: string }) {
  const marks = useStudyMarks();
  const starred = marks.stars.includes(courseId);
  const color = marks.colors[courseId];
  return (
    <div className={styles.marks} role="group" aria-label={t.marks}>
      <button type="button" className={styles.star} aria-pressed={starred} onClick={() => toggleStar(courseId)}>
        <span aria-hidden="true">{starred ? "★" : "☆"}</span>{starred ? t.starred : t.star}
      </button>
      <label>{t.color}
        <span className={styles.swatch} aria-hidden="true" />
        <select value={color ?? ""} autoComplete="off" onChange={(event) => setColor(courseId, event.target.value === "" ? null : Number(event.target.value))}>
          <option value="">{t.colorDefault}</option>
          {COLOR_SLOTS.map((slot) => <option key={slot} value={slot}>{t.colors[slot]}</option>)}
        </select>
      </label>
      <p>{t.marksNote}</p>
    </div>
  );
}
