import { CoursePage } from "../../../../../src/host/student/courses/CoursePage";

/** KOL-WEB-STRANICA: the course page of a student (student.course.get). */
export default async function Page({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = await params;
  return <CoursePage courseId={courseId} />;
}
