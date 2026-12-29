// NF-3 PR-17, F4-PRE-R01: where the deadline stands for a submission, with the teacher's exception for
// this student (student.deadline-history.get, read only when it can matter) and the assignment's late
// rule. Moved out of the steps' page unchanged, so the editor's submission dialog
// and its row after the deadline (late-note) read the same.
import { submitStageOf } from "./model";
import { readException, withLateReads } from "./exception";
import { timingOf, type Timing } from "./timing";

export async function timingForWork(id: string, workState: string, dueAt: string, extendedDueAt: string | null, currentRead: () => boolean = () => true): Promise<Timing> {
  const now = Date.now();
  const stage = submitStageOf(workState, dueAt, extendedDueAt, now);
  const exception = stage.kind === "extended" ? await readException(id, dueAt, extendedDueAt, now) : false;
  // F4-PRE-R01: past the deadline, the assignment's late rule and this student's exceptions say it before the click.
  // An individual extension can expire while its history is in flight.
  if (!currentRead()) return { kind: "unavailable" };
  const received = Date.now();
  const current = submitStageOf(workState, dueAt, extendedDueAt, received);
  return withLateReads(timingOf(current, dueAt, exception, received), id, () => Date.now());
}
