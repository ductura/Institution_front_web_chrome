// F4-PM2-R15: the Draft panel's plan over the generated client (work.plan.get/put). A refusal or a
// failure is never shown as an empty plan: the panel says it could not read or save.
import { browserTransport, createApi } from "../../../../../../src/client/api.ts";

import { planBody, planFromServer, type DraftPlan } from "./draft-model";

export type PlanRead = { readonly kind: "ready"; readonly plan: DraftPlan } | { readonly kind: "signedOut" | "unavailable" };
export type PlanWrite = "saved" | "signedOut" | "unavailable";
/** `stop` ends the call at once (the session ended): it then answers "unavailable" and nothing more is sent. */
export type PlanApi = {
  readonly read: (documentId: string, stop?: AbortSignal) => Promise<PlanRead>;
  readonly write: (documentId: string, plan: DraftPlan, liveKeys: readonly string[] | undefined, stop?: AbortSignal) => Promise<PlanWrite>;
};

type Call = ReturnType<typeof createApi>;
/** A client whose requests end when `signal` aborts; tests give their own. */
export type Connect = (signal: AbortSignal) => Call;
const browserConnect: Connect = (signal) => createApi({ fetchImpl: (input, init) => browserTransport(input, { ...init, signal }) });

/**
 * A plan call that has not answered by then counts as unavailable (the change stays kept and is offered again). A
 * write holds the lock every tab of this browser waits on (plan-writes.ts), so a call that never answers on a bad
 * connection must not keep the other tabs from saving. The call is aborted at the deadline, not only given up: a PUT
 * still on its way after the lock was let go would otherwise reach the server later and overwrite a newer save
 * (work.plan.put has no revision precondition; see the PR, "Otvoreno").
 */
export const PLAN_CALL_DEADLINE_MS = 15_000;
function inTime<T>(connect: Connect, start: (call: Call) => Promise<T>, stop: AbortSignal | undefined): Promise<T> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (stop?.aborted) return Promise.reject(new Error("stopped"));
  stop?.addEventListener("abort", abort, { once: true });
  const timer = setTimeout(abort, PLAN_CALL_DEADLINE_MS);
  const ended = new Promise<never>((_, reject) => { controller.signal.addEventListener("abort", () => reject(new Error("stopped")), { once: true }); });
  return Promise.race([start(connect(controller.signal)), ended]).finally(() => {
    clearTimeout(timer);
    stop?.removeEventListener("abort", abort);
  });
}

export function createPlanApi(connect: Connect = browserConnect): PlanApi {
  return {
    async read(documentId, stop) {
      try {
        const answer = await inTime(connect, (call) => call("work.plan.get", { params: { documentId }, query: undefined, body: undefined }), stop);
        if (answer.ok) return { kind: "ready", plan: planFromServer(answer.body) };
        return { kind: answer.status === 401 ? "signedOut" : "unavailable" };
      } catch {
        return { kind: "unavailable" };
      }
    },
    async write(documentId, plan, liveKeys, stop) {
      try {
        const answer = await inTime(connect, (call) => call("work.plan.put", { params: { documentId }, query: undefined, body: planBody(plan, liveKeys) }), stop);
        if (answer.ok) return "saved";
        return answer.status === 401 ? "signedOut" : "unavailable";
      } catch {
        return "unavailable";
      }
    },
  };
}
