// NAS-R14: the read of the submissions already recorded for an assignment, for the warning on the extension form.
// It goes through the injected `call` (createApi in the host); no network primitive here.
import { askWithheld, type WithheldCall } from "../../../../../../src/client/withheld-reads";
import type { ExtensionSubmission } from "./model";

export type SubmissionsCall = WithheldCall<"teacher.assignment-submissions.post">;

/** The submitted rows of this assignment; null when they cannot be read (never an empty list for a failure or another assignment's answer). */
export async function readExtensionSubmissions(call: SubmissionsCall, assignmentId: string): Promise<readonly ExtensionSubmission[] | null> {
  try {
    const { result } = await askWithheld("teacher.assignment-submissions.post", { params: undefined, query: undefined, body: { assignmentIds: [assignmentId] } }, call);
    if (!result.ok) return null;
    const entry = result.body.assignments.find((a) => a.assignmentId === assignmentId.toLowerCase());
    if (entry === undefined) return null;
    return entry.submissions.flatMap((s) => (s.submitted ? [{ studentId: s.studentId, requestedMinute: s.requestedMinute }] : []));
  } catch {
    return null;
  }
}
