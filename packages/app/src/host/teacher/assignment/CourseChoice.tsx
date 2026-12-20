"use client";

import { Button } from "@ductura/ui";
import { useState } from "react";

import { leaveFor } from "@/client/api";
import { newAssignmentHref } from "@/components/teacher/links";
import { yearHr } from "@/components/teacher/TeacherCourses";
import { assignmentSetupHr } from "@/lib/i18n/messages.hr";

import styles from "./CourseChoice.module.css";

type Course = { id: string; name: string; academicYear: string };

/**
 * The choice of the course for a new assignment: a list with one radio group. The native
 * radios stay focusable (arrow keys move the choice), each label is a row; "Nastavi" opens the form.
 */
export function CourseChoice({ courses, href, go = leaveFor }: {
  courses: Course[]; href: (path: string) => string; go?: (href: string) => void;
}) {
  const [picked, setPicked] = useState<string | null>(courses.length === 1 ? courses[0]!.id : null);
  return (
    <section className={styles.chooser}>
      <h2>{assignmentSetupHr.choose}</h2>
      <form onSubmit={(event) => { event.preventDefault(); if (picked && courses.some(c => c.id === picked)) go(href(newAssignmentHref(picked))); }}>
        <div role="radiogroup" aria-label={assignmentSetupHr.choose} className={styles.group}>
          {courses.map(({ id, name, academicYear }) => (
            <label key={id} className={styles.option}>
              <input type="radio" name="kolegij" value={id} checked={picked === id} className={styles.input}
                onChange={() => setPicked(id)} />
              <span className={styles.mark} aria-hidden="true" />
              <span className={styles.text}>{name}<small>{yearHr(academicYear)}</small></span>
            </label>
          ))}
        </div>
        <div className={styles.actions}><Button type="submit" disabled={picked === null}>{assignmentSetupHr.next}</Button></div>
      </form>
    </section>
  );
}
