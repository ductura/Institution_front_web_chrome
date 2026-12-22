// ANON-OCJENJIVANJE-LOGIKA: puts the code where the server left a name out because the assignment is graded
// anonymously. The state is read only when some row has no name. Any other state, and a failed read, keeps the
// rows as they are: the caller's own neutral label stays, and no name can appear that the server did not send.
import { workCode } from "./codes";
import { anonymousGradingMessages as text } from "./messages.hr";
import { anonymousGradingPort, type GradingCall } from "./port";

export async function withWorkCodes<Row extends { readonly studentId: string; readonly name: string | null }>(
  call: GradingCall, assignmentId: string, rows: readonly Row[],
): Promise<readonly Row[]> {
  if (rows.every((row) => row.name !== null)) return rows;
  const grading = await anonymousGradingPort(() => call).read(assignmentId);
  if (grading.kind !== "ready" || grading.state !== "hidden") return rows;
  return rows.map((row) => row.name !== null ? row : { ...row, name: text.code(workCode(assignmentId, row.studentId)) });
}
