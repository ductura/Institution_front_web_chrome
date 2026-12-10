import { Suspense } from "react";

import TeacherCalendarPage from "../../../../src/host/teacher/calendar/TeacherCalendarPage";

/** NF-N-KAL-WEB: the teacher's calendar (teacher.deadline-calendar.get). */
export default function Page() {
  return (
    <Suspense>
      <TeacherCalendarPage />
    </Suspense>
  );
}
