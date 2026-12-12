import { Suspense } from "react";

import CourseRulesPage from "../../../../../../src/host/teacher/course-rules/CourseRulesPage";

export default async function Page({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = await params;
  return <Suspense><CourseRulesPage key={courseId} courseId={courseId} /></Suspense>;
}
