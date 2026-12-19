// NASLOVNICA-PODACI: the title page takes the student, institution, course and mentor from what the work already
// knows (the session and the assignment's notice), never typed by hand. A fact that is not known stays out.
import type { Cover } from "@/components/editor/pages/cover";

import type { StudentNoticeRead } from "../../../../../../src/client/student-notice.ts";
import { pagedHr as t } from "./messages.hr";

/** What the session says about the student: the display name and the institution (null when not known). */
export type CoverSession = { readonly displayName?: string | null; readonly institution?: string | null };

export type CoverFacts = {
  readonly student?: string;
  readonly university?: string;
  readonly course?: string;
  readonly mentor?: string;
};

const known = (value: string | null | undefined): string | undefined => {
  const text = (value ?? "").replace(/\s+/g, " ").trim();
  return text === "" ? undefined : text;
};

/** The facts of the work; a notice that is loading or cannot be read adds nothing. */
export function coverFactsOf(session: CoverSession | null, read: StudentNoticeRead | null): CoverFacts {
  // The course and mentor are optional fields of student.notice.get (absent or null = not known), as in HostNotice.
  const notice = read?.kind === "available" ? (read.view as { courseName?: string | null; mentorName?: string | null }) : null;
  const facts: { -readonly [K in keyof CoverFacts]: CoverFacts[K] } = {};
  const student = known(session?.displayName);
  const university = known(session?.institution);
  const course = known(notice?.courseName);
  const mentor = known(notice?.mentorName);
  if (student) facts.student = student;
  if (university) facts.university = university;
  if (course) facts.course = course;
  if (mentor) facts.mentor = mentor;
  return facts;
}

/** The cover with the facts on it. The course goes on the line of the kind of work; the institution is not repeated when the faculty rule already names it. */
export function withCoverFacts(cover: Cover, facts: CoverFacts): Cover {
  const university = facts.university && facts.university !== cover.unit && !cover.university ? facts.university : cover.university;
  return {
    ...cover,
    university,
    student: facts.student ?? cover.student,
    mentor: cover.mentor || facts.mentor || "",
    kind: facts.course ? `${cover.kind}, ${t.coverCourse} ${facts.course}` : cover.kind,
  };
}
