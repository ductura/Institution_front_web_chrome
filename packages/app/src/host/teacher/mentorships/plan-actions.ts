import { createApi } from "../../../../../../src/client/api";
import { answerWithKey } from "../../shared/actions/request-key";
import { whyAfterUnknown, type AfterUnknown } from "../../shared/actions/write-outcome";
import type { ApiCall } from "../../shared/api-call";

// WEB-NF6-ETAPE (NF-6 MK-6): the two plan writes the "Etape" card has no button for yet, over the server's
// operations work.milestone-plan.apply-template.post and work.milestone-plan.add.post. A result is
// read only from the server's answer (B-6, 2164); anything the contract does not name is "unknown".

export type Submits = "current_version" | "topic_text";
export type NewStage = { readonly title: string; readonly dueAt?: string; readonly submits: Submits };
export type PlanOutcome = "saved" | "conflict" | "forbidden" | "notFound" | "invalid" | "signedOut" | "unknown"
  /** This request was refused, but an earlier one with the same key may have added the stage. */
  | { readonly unknown: AfterUnknown };

type Answer = { ok: true; status: number; body: unknown } | { ok: false; status: number; code?: string; reason?: string; unconfirmed?: true };
export type PlanCall = ApiCall<"work.milestone-plan.apply-template.post" | "work.milestone-plan.add.post">;

export const planCall = (): PlanCall => createApi();

const isPlan = (body: unknown) =>
  typeof body === "object" && body !== null && Array.isArray((body as { milestones?: unknown }).milestones);

export function planOutcome(answer: Answer): PlanOutcome {
  if (answer.ok) return isPlan(answer.body) ? "saved" : "unknown";
  if (answer.status === 401) return "signedOut";
  const why = whyAfterUnknown(answer);
  if (why !== undefined) return { unknown: why };
  switch (answer.status) {
    case 403: return answer.code === "forbidden" ? "forbidden" : "unknown";
    case 404: return "notFound";
    case 409: return "conflict";
    case 422: return "invalid";
    default: return "unknown";
  }
}

async function settle(run: () => Promise<Answer>): Promise<PlanOutcome> {
  try {
    return planOutcome(await run());
  } catch {
    return "unknown";
  }
}

export function applyTemplate(call: PlanCall, documentId: string): Promise<PlanOutcome> {
  return settle(() => call("work.milestone-plan.apply-template.post", { params: { documentId }, query: undefined, body: undefined }));
}

export function addStage(call: PlanCall, documentId: string, stage: NewStage): Promise<PlanOutcome> {
  const body = stage.dueAt === undefined ? { title: stage.title, submits: stage.submits } : { title: stage.title, dueAt: stage.dueAt, submits: stage.submits };
  // ARH-S9b: the same stage after a lost answer goes with the same key, so it is not added twice.
  return settle(() => answerWithKey(`work.milestone-plan.add.post:${documentId}`, body, (requestKey) =>
    call("work.milestone-plan.add.post", { params: { documentId }, query: undefined, body: { ...body, requestKey } }), { expected: (answer) => isPlan(answer.body) }));
}
