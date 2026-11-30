// F4-PM2-R15: the Draft panel's plan over the generated client (work.plan.get/put). A refusal or a
// failure is never shown as an empty plan: the panel says it could not read or save.
import { createApi } from "../../../../../../src/client/api.ts";

import { planBody, planFromServer, type DraftPlan } from "./draft-model";

export type PlanRead = { readonly kind: "ready"; readonly plan: DraftPlan } | { readonly kind: "signedOut" | "unavailable" };
export type PlanWrite = "saved" | "signedOut" | "unavailable";
export type PlanApi = {
  readonly read: (documentId: string) => Promise<PlanRead>;
  readonly write: (documentId: string, plan: DraftPlan, liveKeys: readonly string[] | undefined) => Promise<PlanWrite>;
};

type Call = ReturnType<typeof createApi>;

/**
 * A plan call that has not answered by then counts as unavailable (the change stays kept and is offered again). A
 * write holds the lock every tab of this browser waits on (plan-writes.ts), so a call that never answers on a bad
 * connection must not keep the other tabs from saving.
 */
export const PLAN_CALL_DEADLINE_MS = 15_000;
function inTime<T>(answer: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("deadline")), PLAN_CALL_DEADLINE_MS); });
  return Promise.race([answer, late]).finally(() => clearTimeout(timer));
}

export function createPlanApi(call: Call = createApi()): PlanApi {
  return {
    async read(documentId) {
      try {
        const answer = await inTime(call("work.plan.get", { params: { documentId }, query: undefined, body: undefined }));
        if (answer.ok) return { kind: "ready", plan: planFromServer(answer.body) };
        return { kind: answer.status === 401 ? "signedOut" : "unavailable" };
      } catch {
        return { kind: "unavailable" };
      }
    },
    async write(documentId, plan, liveKeys) {
      try {
        const answer = await inTime(call("work.plan.put", { params: { documentId }, query: undefined, body: planBody(plan, liveKeys) }));
        if (answer.ok) return "saved";
        return answer.status === 401 ? "signedOut" : "unavailable";
      } catch {
        return "unavailable";
      }
    },
  };
}
