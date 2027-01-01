import CommentReplyPage from "../../../../../../src/host/student/comment-reply/CommentReplyPage";

/** A short answer to the mentor's comment, without the editor (IDE-T2). */
export default async function Page({ params }: { params: Promise<{ assignmentId: string }> }) {
  const { assignmentId } = await params;
  return <CommentReplyPage assignmentId={assignmentId} />;
}
