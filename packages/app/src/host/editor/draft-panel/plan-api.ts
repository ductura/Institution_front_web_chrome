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

export function createPlanApi(call: Call = createApi()): PlanApi {
  return {
    async read(documentId) {
      try {
        const answer = await call("work.plan.get", { params: { documentId }, query: undefined, body: undefined });
        if (answer.ok) return { kind: "ready", plan: planFromServer(answer.body) };
        return { kind: answer.status === 401 ? "signedOut" : "unavailable" };
      } catch {
        return { kind: "unavailable" };
      }
    },
    async write(documentId, plan, liveKeys) {
      try {
        const answer = await call("work.plan.put", { params: { documentId }, query: undefined, body: planBody(plan, liveKeys) });
        if (answer.ok) return "saved";
        return answer.status === 401 ? "signedOut" : "unavailable";
      } catch {
        return "unavailable";
      }
    },
  };
}
