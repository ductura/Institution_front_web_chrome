import TeacherNotice from "../../../../../src/host/teacher/assignment/TeacherNotice";

/** The notice of an assignment at the teacher's own address (NAZ-ULOGE-ADRESE); the student's is /student/zadatak/[id]. */
export default async function Page({ params }: { params: Promise<{ assignmentId: string }> }) {
  const { assignmentId } = await params;
  return <TeacherNotice key={assignmentId} assignmentId={assignmentId} />;
}
