import { Suspense } from "react";

import CourseCopyPage from "../../../../../../src/host/teacher/course-copy/CourseCopyPage";

export default async function Page({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = await params;
  return <Suspense><CourseCopyPage key={courseId} courseId={courseId} /></Suspense>;
}
