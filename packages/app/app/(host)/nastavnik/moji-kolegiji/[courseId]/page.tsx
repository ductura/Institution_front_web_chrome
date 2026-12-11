import { Suspense } from "react";

import { TeacherCoursePage } from "../../../../../src/host/pages";

/** Daniel 9. 12.: the page of one teacher's course, opened from its card on N-01 (teacher.courses.get). */
export default async function Page({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = await params;
  return <Suspense><TeacherCoursePage courseId={courseId} /></Suspense>;
}
