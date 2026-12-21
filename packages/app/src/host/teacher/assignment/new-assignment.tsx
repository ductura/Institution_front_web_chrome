"use client";

import { useState } from "react";
import { Button, Card, Dialog, LinkArrow, Select } from "@ductura/ui";

import { createApi, leaveFor } from "@/client/api";
import { yearHr } from "@/components/teacher/TeacherCourses";
import { newAssignmentHref } from "@/components/teacher/links";
import { readTeacherCourses, type TeacherCourse } from "@/components/teacher/teacher-courses-read";
import { assignmentSetupHr, messagesHr } from "@/lib/i18n/messages.hr";

import styles from "./CourseChoice.module.css";
import { CourseChoice } from "./CourseChoice";
import AssignmentForm from "../assignment-form/AssignmentForm";

import { AssignmentPage, useAssignmentRead } from "./page-state";

const path = "/nastavnik/zadatak/novi";
const t = messagesHr.teacher.existingCourse;

/** Only one form is mounted. A switch opens the other course through its own route,
 * so its groups, publishing state and recovery key cannot come from the old course. */
function CourseEditor({ selected, courses, href, phase, setPhase }: {
  phase: string; setPhase: (phase: string) => void;
  selected: TeacherCourse; courses: TeacherCourse[]; href: (path: string) => string;
}) {
  const [dirty, setDirty] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const other = courses.find(c => c.id === pending && c.id !== selected.id);
  const target = other ? href(newAssignmentHref(other.id)) : null;
  const close = () => setPending(null);
  return (
    <div className={styles.editor}>
      {phase === "form" && <div className={styles.intro}>
        <p>Prije objave možete provjeriti što će studenti vidjeti.</p>
        {courses.length === 1 ? <strong>{selected.name}, {yearHr(selected.academicYear)}</strong> :
          <Select label="Kolegij" value={selected.id} className={styles.picker}
            options={courses.map(c => ({ value: c.id, label: c.name + ", " + yearHr(c.academicYear) }))}
            onChange={event => setPending(event.target.value)} />}
      </div>}
      <AssignmentForm course={selected} cancelHref={href("/nastavnik/moji-kolegiji")}
        onPhaseChange={setPhase} onDirtyChange={setDirty} />
      {phase === "form" && other && target && <Dialog open title="Promijeniti kolegij?" onClose={close}
        actions={<>
          <Button tone="secondary" onClick={close}>Ostani na obrascu</Button>
          <Button onClick={() => leaveFor(target)}>{dirty ? "Odbaci izmjene i nastavi" : "Promijeni kolegij"}</Button>
        </>}>
        <div className={styles.confirm}>
          <p>Otvorit ćete novi obrazac za kolegij <strong>{other.name}, {yearHr(other.academicYear)}</strong>.</p>
          {dirty && <>
            <p>Ako nastavite ovdje, izgubit ćete izmjene na ovom obrascu.</p>
            <a href={target} target="_blank" rel="noopener" onClick={close}>Otvori drugi kolegij u novoj kartici</a>
          </>}
        </div>
      </Dialog>}
    </div>
  );
}

export default function NewAssignmentPage({ courseId }: { courseId?: string | string[] }) {
  const [phase, setPhase] = useState("form");
  const [read, retry] = useAssignmentRead(path, async () => {
    const courses = await readTeacherCourses(createApi());
    return courses.kind === "ready" ? { kind: "ready", value: courses.courses } : courses;
  });

  return (
    <AssignmentPage title={phase === "review" ? "Pregled i objava" : "Novi zadatak"} read={read} retry={retry} unavailable={t.unavailable}>
      {(courses, href) => {
        if (courseId !== undefined) {
          const selected = typeof courseId === "string" && courses.find((course) => course.id.toLowerCase() === courseId.toLowerCase());
          return selected ? <CourseEditor key={selected.id} selected={selected} courses={courses} href={href} phase={phase} setPhase={setPhase} /> : (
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
