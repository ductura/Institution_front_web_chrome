// FUN-ETAPE-PREDAJA-WEB: what the student's "Etape" section reads, through the contract only: student-work.works.get (own
// works) and work.milestone-states.get per work (src/client/milestone-submit). A refusal is never "no stages": signed out
// and unavailable are states of their own; a work whose stages cannot be read is left out only when it is not there (404).
import type { createApi } from "@/client/api";
import { readStudentMilestones, type StudentMilestone } from "../../../../../../src/client/milestone-submit";

type Api = ReturnType<typeof createApi>;
const SIGNED_OUT: ReadonlySet<string> = new Set(["unauthorized", "session_expired"]);
/** One read of the page is bounded: the newest works only. */
export const MAX_WORKS = 50;

export type StageWork = { readonly workId: string; readonly assignmentId: string; readonly title: string; readonly courseName: string; readonly milestones: readonly StudentMilestone[] };
export type StagesView =
  | { readonly kind: "ready"; readonly works: readonly StageWork[] }
  | { readonly kind: "empty" }
  | { readonly kind: "signedOut" }
  | { readonly kind: "unavailable" };

async function attempt<T>(run: () => Promise<T>): Promise<T | null> {
  try { return await run(); } catch { return null; }
}

/** The works in progress of the student that have at least one stage, each with its stages in the server's order. */
export async function readCourseStages(call: Api): Promise<StagesView> {
  const list = await attempt(() => call("student-work.works.get", { params: undefined, query: undefined, body: undefined }));
  if (list === null) return { kind: "unavailable" };
  if (!list.ok) return SIGNED_OUT.has(list.code) || list.status === 401 ? { kind: "signedOut" } : { kind: "unavailable" };
  const own = list.body.works.filter((w) => w.state === "in_progress").slice(0, MAX_WORKS);
  const each = await Promise.all(own.map(async (w) => ({ w, read: await attempt(() => readStudentMilestones(w.workId, call)) })));
  if (each.some((e) => e.read !== null && !e.read.ok && e.read.status === 401)) return { kind: "signedOut" };
  // Another student's work reads as an unknown one (404): it is left out. Any other failure is not "no stages".
  if (each.some((e) => e.read === null || (!e.read.ok && e.read.status !== 404))) return { kind: "unavailable" };
  const works: StageWork[] = [];
  for (const { w, read } of each) {
    if (read !== null && read.ok && read.body.milestones.length > 0) {
      works.push({ workId: w.workId, assignmentId: w.assignmentId, title: w.assignmentTitle, courseName: w.courseName, milestones: read.body.milestones });
    }
  }
  return works.length === 0 ? { kind: "empty" } : { kind: "ready", works };
}
