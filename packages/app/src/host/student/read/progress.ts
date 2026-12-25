import { createApi } from "../../../../../../src/client/api.ts";

/** What a row says of one work: its words (absent when the server cannot count them), its last writing and the teacher's comments. */
export type WorkProgress = {
  readonly words?: number;
  readonly editedAt?: string;
  readonly feedback: "none" | "read" | "new";
};
export type WorksProgress = ReadonlyMap<string, WorkProgress>;

/**
 * IDE-T8: each of the student's own works by assignment id, as the server counts its words (the editor's own count). A
 * read that fails is null: the desk then says nothing about words or comments, never zero.
 */
export async function readWorksProgress(call: ReturnType<typeof createApi> = createApi()): Promise<WorksProgress | null> {
  const read = await call("student.assignment-progress.get", { params: undefined, query: undefined, body: undefined }).catch(() => null);
  if (read === null || !read.ok) return null;
  return new Map(read.body.assignments.map((a) => [a.assignmentId, {
    ...(a.wordCount === null ? {} : { words: a.wordCount }),
    ...(a.lastEditedAt === null ? {} : { editedAt: a.lastEditedAt }),
    feedback: a.feedbackUnread ? "new" : a.hasFeedback ? "read" : "none",
  }]));
}
