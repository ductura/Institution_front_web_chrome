// FUN-NAV-KOLEGIJI-KODOVI: the pure part of "Kolegiji i kodovi za upis", without React or a network call.
import type { TeacherCourse } from "../../../../../../src/components/teacher/teacher-courses-read";
import { codeStateText, type CodeState } from "../../teacher/assignment-card/code-state";
import { assignmentCardMessages as card } from "../../teacher/assignment-card/messages.hr";
import { roleOf, type CardRole } from "../../teacher/assignment-card/model";
import type { TeachingTeamView } from "../../../../../../src/client/teaching-team";

export const COURSE_CODES_PATH = "/nastavnik/kolegiji-i-kodovi";

/** The code field's words: the holder's state as read, a collaborator is told who issues it, an unread role is "unknown". */
export function codeFieldText(role: CardRole, state: CodeState | null): string {
  if (role === "collaborator") return card.codeHolderIssues;
  return codeStateText(role === "holder" ? state ?? { kind: "unknown" } : { kind: "unknown" });
}

/** Only the holder issues a code; the link opens the course page's own `?kod=` entry. */
export const issuesCode = (view: TeachingTeamView | null): boolean => roleOf(view) === "holder";

export const issueCodeHref = (course: Pick<TeacherCourse, "id">): string => `/nastavnik/moji-kolegiji/${encodeURIComponent(course.id)}?kod=${encodeURIComponent(course.id)}`;
