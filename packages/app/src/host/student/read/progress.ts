import { createApi } from "../../../../../../src/client/api.ts";

export type WorkWords = ReadonlyMap<string, number>;

/**
 * IDE-T8: how many words each of the student's own works has, by assignment id, as the server counts them (the editor's
 * own count). A work the server cannot count is left out, and a read that fails is null: the desk then says nothing
 * about words, never zero.
 */
export async function readWorkWords(call: ReturnType<typeof createApi> = createApi()): Promise<WorkWords | null> {
  const read = await call("student.assignment-progress.get", { params: undefined, query: undefined, body: undefined }).catch(() => null);
  if (read === null || !read.ok) return null;
  return new Map(read.body.assignments.flatMap((a) => (a.wordCount === null ? [] : [[a.assignmentId, a.wordCount] as const])));
}
