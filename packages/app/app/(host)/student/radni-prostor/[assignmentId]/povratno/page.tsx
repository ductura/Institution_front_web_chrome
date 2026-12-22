import FeedbackHistoryPage from "../../../../../../src/host/student/feedback-history/FeedbackHistoryPage";

/** "Povratne informacije" (STE-NOV-3): the teacher's feedback on one work through all its versions. */
export default async function Page({ params }: { params: Promise<{ assignmentId: string }> }) {
  const { assignmentId } = await params;
  return <FeedbackHistoryPage assignmentId={assignmentId} />;
}
