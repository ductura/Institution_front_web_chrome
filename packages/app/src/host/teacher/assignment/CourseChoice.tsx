"use client";

import { Button, Select } from "@ductura/ui";
import { useState } from "react";

import { leaveFor } from "@/client/api";
import { newAssignmentHref } from "@/components/teacher/links";
import { yearHr } from "@/components/teacher/TeacherCourses";
import { assignmentSetupHr } from "@/lib/i18n/messages.hr";

import styles from "./CourseChoice.module.css";

type Course = { id: string; name: string; academicYear: string };

export function CourseChoice({ courses, href, go = leaveFor }: {
  courses: Course[]; href: (path: string) => string; go?: (href: string) => void;
}) {
  const [picked, setPicked] = useState(courses.length === 1 ? courses[0]!.id : "");
  const selected = courses.find(c => c.id === picked);
  return (
    <form className={styles.chooser} onSubmit={(event) => {
      event.preventDefault();
      if (selected) go(href(newAssignmentHref(selected.id)));
    }}>
      <p>Odaberite kolegij za koji pripremate zadatak. Prije objave možete provjeriti što će studenti vidjeti.</p>
      <div className={styles.choiceRow}>
        <Select label={assignmentSetupHr.choose} className={styles.picker} name="kolegij"
          placeholder={courses.length > 1 ? "Odaberite kolegij" : undefined} value={selected?.id ?? ""}
          options={courses.map(c => ({ value: c.id, label: c.name + ", " + yearHr(c.academicYear) }))}
          onChange={event => setPicked(event.currentTarget.value)} />
        <Button type="submit" disabled={!selected}>{assignmentSetupHr.next}</Button>
      </div>
      {selected && <p className={styles.destination} role="status">{selected.name}, {yearHr(selected.academicYear)}</p>}
    </form>
  );
}
