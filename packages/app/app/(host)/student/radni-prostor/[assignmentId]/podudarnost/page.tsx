import StudentSimilarityPage from "../../../../../../src/host/student/similarity/StudentSimilarityPage";

/** The student's own similarity check (work.similarity.get, D-260). */
export default async function Page({ params }: { params: Promise<{ assignmentId: string }> }) {
  const { assignmentId } = await params;
  return <StudentSimilarityPage assignmentId={assignmentId} />;
}
