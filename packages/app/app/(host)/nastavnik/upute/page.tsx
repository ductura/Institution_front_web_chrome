import HelpGuidePage from "../../../../src/host/help/HelpGuidePage";
import { teacherGuideHr } from "../../../../src/host/teacher/guide/messages.hr";

/** UPUTE-NASTAVNIK-ADMIN: the teacher's guide; the host opens it only for the teacher's role (src/routes.ts). */
export default function Page() {
  return <HelpGuidePage guide={teacherGuideHr} testId="teacher-guide" />;
}
