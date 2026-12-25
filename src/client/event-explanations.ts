// The student's explanations of the events of a work (Ductus#2083, R11): work.event-explanations.get reads the whole trail,
// work.event-explanations.post adds one. An explanation is only added; a later one names the one it replaces.
import type { createApi } from "./api";

type Api = ReturnType<typeof createApi>;

export const EXPLANATION_CONTEXTS = ["own_notes", "dictated", "own_earlier_text", "moved_within_work", "other"] as const;
export type ExplanationContext = (typeof EXPLANATION_CONTEXTS)[number];
/** Longest text, in code points. */
export const MAX_EXPLANATION_LENGTH = 1000;

export type EventExplanation = {
  readonly id: string; readonly eventId: string; readonly context: ExplanationContext; readonly text: string | null;
  readonly supersedes: string | null; readonly createdAt: string;
};
export type ExplanationInput = Pick<EventExplanation, "eventId" | "context" | "text" | "supersedes">;
export type ExplanationList = { readonly kind: "ok"; readonly rows: readonly EventExplanation[] } | { readonly kind: "signedOut" | "unavailable" };
/** `moved`: the event has a newer explanation than the one named. `unknown`: it is not known whether it was recorded. */
export type ExplanationSend = { readonly kind: "ok"; readonly row: EventExplanation } | { readonly kind: "signedOut" | "forbidden" | "invalid" | "moved" | "unknown" };
export interface EventExplanationsPort {
  list(documentId: string): Promise<ExplanationList>;
  send(documentId: string, input: ExplanationInput): Promise<ExplanationSend>;
}

function refused(status: number, code: string): Exclude<ExplanationSend, { kind: "ok" }> {
  if (status === 401) return { kind: "signedOut" };
  if (status === 403 || status === 404) return { kind: "forbidden" };
  if (status === 409) return { kind: "moved" };
  if (code === "client_rejected" || [400, 413, 415, 422].includes(status)) return { kind: "invalid" };
  return { kind: "unknown" };
}

export function createEventExplanations(call: Api): EventExplanationsPort {
  return {
    async list(documentId) {
      try {
        const result = await call("work.event-explanations.get", { params: { documentId }, query: undefined, body: undefined });
        if (!result.ok) return { kind: result.status === 401 ? "signedOut" : "unavailable" };
        return { kind: "ok", rows: result.body.explanations.map(({ explanationId, ...row }) => ({ ...row, id: explanationId })) };
      } catch {
        return { kind: "unavailable" };
      }
    },
    async send(documentId, input) {
      try {
        const result = await call("work.event-explanations.post", { params: { documentId }, query: undefined, body: { ...input } });
        if (!result.ok) return refused(result.status, result.code);
        return { kind: "ok", row: { ...input, id: result.body.explanationId, createdAt: result.body.createdAt } };
      } catch {
        return { kind: "unknown" };
      }
    },
  };
}
