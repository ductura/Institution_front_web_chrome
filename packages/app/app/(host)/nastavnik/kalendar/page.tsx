import { Suspense } from "react";

import { calendarDay } from "../../../../src/host/teacher/calendar/model";
import TeacherCalendarPage from "../../../../src/host/teacher/calendar/TeacherCalendarPage";

/** NF-N-KAL-WEB: the teacher's calendar (teacher.deadline-calendar.get). */
export default async function Page({ searchParams }: { searchParams: Promise<{ dan?: string | string[] }> }) {
  const day = calendarDay((await searchParams).dan);
  return (
    <Suspense>
      <TeacherCalendarPage key={day} initialDay={day} />
    </Suspense>
  );
}
