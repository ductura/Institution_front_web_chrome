// ED-CIJELI B103: the student's own deadline of each chapter, kept with the work's plan. Reading takes the deadlines
// of the plan answer. A change reads the plan the server holds now, puts that plan back unchanged with only this
// chapter's day added, replaced or removed, and is ordered with every other plan write of the work (plan-writes.ts).
// A plan write that carries no `dues` (the Draft panel) leaves the deadlines as they are.
import { validDueDay, type ChapterDues } from "./draft-model";
import { createPlanApi, type PlanApi } from "./plan-api";
import { tabWrites, type WriteQueue } from "./plan-writes";

export type DuesRead = { readonly kind: "ready"; readonly dues: ChapterDues } | { readonly kind: "signedOut" | "unavailable" };
export type DueWrite = { readonly kind: "saved"; readonly dues: ChapterDues } | { readonly kind: "conflict" | "uncertain" | "signedOut" | "unavailable" };

export type DuesApi = {
  readonly read: (documentId: string, stop?: AbortSignal) => Promise<DuesRead>;
  /** Sets the day of a chapter, or removes its deadline with `null`. */
  readonly set: (documentId: string, nodeId: string, day: string | null, stop?: AbortSignal) => Promise<DueWrite>;
};

export function createDuesApi(plan: PlanApi = createPlanApi(), queue: WriteQueue = tabWrites): DuesApi {
  return {
    async read(documentId, stop) {
      const answer = await plan.read(documentId, stop).catch((): { kind: "unavailable" } => ({ kind: "unavailable" }));
      return answer.kind === "ready" ? { kind: "ready", dues: answer.dues ?? {} } : { kind: answer.kind };
    },
    set(documentId, nodeId, day, stop) {
      if (day !== null && !validDueDay(day)) return Promise.resolve({ kind: "unavailable" });
      return queue.run(documentId, async (): Promise<DueWrite> => {
        // The first write may meet a plan another device has just changed: one fresh read and one more write.
        for (let attempt = 0; attempt < 2; attempt += 1) {
          const current = await plan.read(documentId, stop).catch((): { kind: "unavailable" } => ({ kind: "unavailable" }));
          if (current.kind !== "ready") return { kind: current.kind };
          const held = current.dues ?? {};
          if ((held[nodeId] ?? null) === day) return { kind: "saved", dues: held };
          const next: Record<string, string> = { ...held };
          if (day === null) delete next[nodeId];
          else next[nodeId] = day;
          const result = await plan.write(documentId, current.plan, current.stateVersion, undefined, stop, next)
            .catch((): { kind: "uncertain" } => ({ kind: "uncertain" }));
          if (result.kind === "saved") return { kind: "saved", dues: result.dues ?? next };
          if (result.kind !== "conflict") return { kind: result.kind };
        }
        return { kind: "conflict" };
      });
    },
  };
}
