// STU-PLAN-WEB test support: an in-memory student.assignment-plan.get/put and plan suggestion, by the contract of
// Institution_server server/contracts/routes/student-task-plan.ts (whole list with expectedStateVersion, 409 on an
// old version, "0" for a plan never written). Invented data only.
import type { Step } from "./plan";
import { stubCall } from "../../shared/api-call-stub";
import { forgetPlans, setPlanClient } from "./plan-store";

type Plan = { steps: Step[]; version: number };
type Suggestion =
  | { status: "planned"; wordGoal: number; today: string; deadlineDay: string; steps: { day: string; words: number }[] }
  | { status: "deadline_passed" | "no_goal"; today: string; deadlineDay: string };

export type FakePlanServer = {
  session: (scope: string | null) => void;
  page: (scope: string | null) => void;
  /** The plan as the server keeps it. */
  steps: (taskId: string) => Step[];
  version: (taskId: string) => number;
  /** Another tab or device writes the plan. */
  seed: (taskId: string, steps: Step[]) => void;
  /** The next calls of this kind answer with this status (one per entry). */
  fail: (kind: "get" | "put", ...statuses: number[]) => void;
  suggest: (taskId: string, suggestion: Suggestion) => void;
  readonly calls: { id: string; params: unknown; query: unknown; body: unknown }[];
};

const fail = (status: number, code: string) => ({ ok: false as const, status, code });

/** Installs the fake for plan-store and forgets every plan the page had. */
export function installFakePlanServer(): FakePlanServer {
  let page: string | null = "a".repeat(64);
  let session: string | null = page;
  const plans = new Map<string, Plan>();
  const suggestions = new Map<string, Suggestion>();
  const failures = { get: [] as number[], put: [] as number[] };
  const calls: FakePlanServer["calls"] = [];
  const plan = (taskId: string): Plan => plans.get(taskId) ?? { steps: [], version: 0 };
  const client = async (id: string, input: { params?: unknown; query?: unknown; body?: unknown }) => {
    calls.push({ id, params: input.params, query: input.query, body: input.body });
    const taskId = (input.params as { assignmentId?: string } | undefined)?.assignmentId ?? "";
    if (id === "profile.me.get") return session
      ? { ok: true as const, status: 200, body: { journalScope: session } } : fail(401, "signed_out");
    if (id === "student.assignment-plan.get") {
      const status = failures.get.shift();
      if (status !== undefined) return fail(status, "unavailable");
      const kept = plan(taskId);
      return { ok: true as const, status: 200, body: { steps: structuredClone(kept.steps), stateVersion: String(kept.version) }, headers: {} };
    }
    if (id === "student.assignment-plan.put") {
      const status = failures.put.shift();
      if (status !== undefined) return fail(status, status === 409 ? "conflict" : "unavailable");
      const body = input.body as { expectedStateVersion: string; steps: Step[] };
      const kept = plan(taskId);
      if (body.expectedStateVersion !== String(kept.version)) return fail(409, "conflict");
      const next = { steps: structuredClone(body.steps), version: kept.version + 1 };
      plans.set(taskId, next);
      return { ok: true as const, status: 200, body: { steps: structuredClone(next.steps), stateVersion: String(next.version) }, headers: {} };
    }
    if (id === "student.assignment-plan-suggestion.get") {
      const found = suggestions.get(taskId);
      return found ? { ok: true as const, status: 200, body: found, headers: {} } : fail(503, "unavailable");
    }
    return fail(503, "unavailable");
  };
  forgetPlans();
  setPlanClient(stubCall(client), () => page);
  return {
    page: scope => { page = scope; },
    session: scope => { session = scope; },
    steps: (taskId) => structuredClone(plan(taskId).steps),
    version: (taskId) => plan(taskId).version,
    seed: (taskId, steps) => { plans.set(taskId, { steps: structuredClone(steps), version: plan(taskId).version + 1 }); },
    fail: (kind, ...statuses) => { failures[kind].push(...statuses); },
    suggest: (taskId, suggestion) => { suggestions.set(taskId, suggestion); },
    calls,
  };
}

/** Lets every read and write in flight finish. */
export async function settlePlans(): Promise<void> {
  for (let i = 0; i < 10; i += 1) await Promise.resolve();
  await new Promise((resolve) => setTimeout(resolve, 0));
  for (let i = 0; i < 10; i += 1) await Promise.resolve();
}
