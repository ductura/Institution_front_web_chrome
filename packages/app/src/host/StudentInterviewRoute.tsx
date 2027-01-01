"use client";

// Composes the student's interview page with the moments of their own work. Those are read by the summary's own module,
// which is teacher code, so neither the student's page nor the shared part may import it (ARH-G3).
import StudentInterviewPage from "./student/interview/StudentInterviewPage";
import { n10Port } from "./teacher/n10/port";
import { momentPortOf } from "./teacher/work-origin/moment-port";

const ownMoments = momentPortOf(n10Port(() => true));

export default function StudentInterviewRoute({ assignmentId }: { assignmentId: string }) {
  return <StudentInterviewPage assignmentId={assignmentId} moments={ownMoments} />;
}
