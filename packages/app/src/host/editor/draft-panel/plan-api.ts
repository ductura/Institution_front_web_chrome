// DAN-626: the Draft panel's versioned plan over the generated client. A refusal or a
// failure is never shown as an empty plan: the panel says it could not read or save.
import { browserTransport, createApi } from "../../../../../../src/client/api.ts";

import { duesBody, duesFromServer, planBody, planFromServer, type ChapterDues, type DraftPlan } from "./draft-model";

export type PlanVersions = { readonly stateVersion: string; readonly lastClearedVersion: string };
/** `dues`: the chapter deadlines the server answered (absent when the answer carried none). */
export type PlanSnapshot = PlanVersions & { readonly plan: DraftPlan; readonly dues?: ChapterDues };
export type PlanRead = ({ readonly kind: "ready" } & PlanSnapshot) | { readonly kind: "signedOut" | "unavailable" };
export type PlanWrite = ({ readonly kind: "saved" } & PlanSnapshot) | { readonly kind: "conflict" | "uncertain" | "signedOut" | "unavailable" };
/** `stop` ends the call at once (the session ended): it then answers "unavailable" and nothing more is sent. */
export type PlanApi = {
  readonly read: (documentId: string, stop?: AbortSignal) => Promise<PlanRead>;
  /** `dues` is sent only when given (a changed deadline); a write without it leaves the saved deadlines as they are. */
  readonly write: (documentId: string, plan: DraftPlan, expectedStateVersion: string, liveKeys?: readonly string[], stop?: AbortSignal, dues?: ChapterDues) => Promise<PlanWrite>;
};

type Call = ReturnType<typeof createApi>;
/** A client whose requests end when `signal` aborts; tests give their own. */
export type Connect = (signal: AbortSignal) => Call;
const browserConnect: Connect = (signal) => createApi({ fetchImpl: (input, init) => browserTransport(input, { ...init, signal }) });

/**
 * A plan call that has not answered by then counts as unavailable (the change stays kept and is offered again). A
 * write holds the lock every tab of this browser waits on (plan-writes.ts), so a call that never answers on a bad
 * connection must not keep the other tabs from saving. A PUT can already have reached the server when it times
 * out. Its result is uncertain until a read checks the version and saved content.
 */
export const PLAN_CALL_DEADLINE_MS = 15_000;
const VERSION_MAX = 9223372036854775807n;
function version(value: unknown): value is string {
  return typeof value === "string" && /^(?:0|[1-9][0-9]{0,18})(?![\s\S])/u.test(value) && BigInt(value) <= VERSION_MAX;
}

export function planVersions(value: { stateVersion?: unknown; lastClearedVersion?: unknown }): PlanVersions | null {
  const { stateVersion, lastClearedVersion } = value;
  return version(stateVersion) && version(lastClearedVersion) && BigInt(lastClearedVersion) <= BigInt(stateVersion)
    ? { stateVersion, lastClearedVersion } : null;
}

function snapshot(body: PlanVersions & { dues?: unknown }): PlanSnapshot | null {
  const versions = planVersions(body);
  if (versions === null) return null;
  return { ...versions, plan: planFromServer(body), ...(Array.isArray(body.dues) ? { dues: duesFromServer(body.dues) } : {}) };
}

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
        const answer = await inTime(connect, (call) => call("work.plan.state.get", { params: { documentId }, query: undefined, body: undefined }), stop);
        if (answer.ok) {
          const current = snapshot(answer.body);
          return current === null ? { kind: "unavailable" } : { kind: "ready", ...current };
        }
        return { kind: answer.status === 401 ? "signedOut" : "unavailable" };
      } catch {
        return { kind: "unavailable" };
      }
    },
    async write(documentId, plan, expectedStateVersion, liveKeys, stop, dues) {
      if (!version(expectedStateVersion)) return { kind: "unavailable" };
      try {
        const answer = await inTime(connect, (call) => call("work.plan.state.put", {
          params: { documentId }, query: undefined,
          body: { ...planBody(plan, liveKeys), expectedStateVersion, ...(dues === undefined ? {} : { dues: duesBody(dues) }) },
        }), stop);
        if (answer.ok) {
          const current = snapshot(answer.body);
          return current !== null && BigInt(current.stateVersion) === BigInt(expectedStateVersion) + 1n
            ? { kind: "saved", ...current } : { kind: "uncertain" };
        }
        if (answer.status === 401) return { kind: "signedOut" };
        if (answer.status === 409) return { kind: "conflict" };
        return { kind: answer.status >= 500 || (answer.status < 400 && answer.code === "unexpected") ? "uncertain" : "unavailable" };
      } catch {
        return { kind: stop?.aborted ? "unavailable" : "uncertain" };
      }
    },
  };
}
