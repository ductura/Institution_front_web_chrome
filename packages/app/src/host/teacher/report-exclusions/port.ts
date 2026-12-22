// The ports of "Isključeno iz izvještaja" (IZVJ-UKLONI-IZVOR-LOGIKA), through createApi, which also holds each
// answer to the generated schema:
//   work.report-exclusions.get           { documentId }                 -> 200 { exclusions }  (owner and readers, the same answer)
//   work.report-exclusions.post          { documentId } { target, reason, text } -> 201 (course teacher only)
//   work.report-exclusion-restore.post   { documentId, exclusionId } { text }   -> 200
// The candidates come from work.origin-segments.get and work.assistant-match.get (both already read by the map).
import { createApi, type ApiOptions } from "@/client/api";

import { writeOutcome, type AnyAnswer } from "../../shared/actions/write-outcome";
import { candidatesOf, type Candidate, type Exclusion, type ExclusionReason, type ExclusionTarget } from "./model";

export type ExclusionsRead =
  | { readonly kind: "ready"; readonly exclusions: readonly Exclusion[] }
  | { readonly kind: "signedOut" } | { readonly kind: "notFound" } | { readonly kind: "unavailable" };
export type CandidatesRead =
  | { readonly kind: "ready"; readonly candidates: readonly Candidate[] }
  | { readonly kind: "signedOut" } | { readonly kind: "notFound" } | { readonly kind: "unavailable" };
export type ActionOutcome = "ok" | "signedOut" | "notFound" | "forbidden" | "conflict" | "invalid" | "unavailable" | "unconfirmed";

export type ExclusionsPort = {
  list(documentId: string): Promise<ExclusionsRead>;
  candidates(documentId: string): Promise<CandidatesRead>;
  exclude(documentId: string, target: ExclusionTarget, reason: ExclusionReason, text: string): Promise<ActionOutcome>;
  restore(documentId: string, exclusionId: string, text: string): Promise<ActionOutcome>;
};

const failed = (status: number | null): "signedOut" | "notFound" | "unavailable" =>
  status === 401 ? "signedOut" : status === 404 || status === 403 ? "notFound" : "unavailable";

// A write whose answer was lost, or is not the promised one, may be written: "unconfirmed", never "failed".
function outcomeOf(result: AnyAnswer & { readonly status: number }, success: number): ActionOutcome {
  if (result.ok) return result.status === success ? "ok" : "unconfirmed";
  if (writeOutcome(result).kind === "unconfirmed") return "unconfirmed";
  switch (result.status) {
    case 401: return "signedOut";
    case 403: return "forbidden";
    case 404: return "notFound";
    case 409: return "conflict";
    case 422: return "invalid";
    default: return "unavailable";
  }
}

export function exclusionsPort(options?: ApiOptions): ExclusionsPort {
  return {
    async list(documentId) {
      if (documentId.length === 0) return { kind: "notFound" };
      try {
        const answer = await createApi(options)("work.report-exclusions.get", { params: { documentId }, query: undefined, body: undefined });
        return answer.ok ? { kind: "ready", exclusions: answer.body.exclusions } : { kind: failed(answer.status) };
      } catch {
        return { kind: "unavailable" };
      }
    },
    async candidates(documentId) {
      if (documentId.length === 0) return { kind: "notFound" };
      try {
        const call = createApi(options);
        const input = { params: { documentId }, query: undefined, body: undefined };
        const [ranges, match] = await Promise.all([
          call("work.origin-segments.get", { params: { documentId }, query: {}, body: undefined }),
          call("work.assistant-match.get", input),
        ]);
        if (!ranges.ok) return { kind: failed(ranges.status) };
        // The match is a flagged feature: while it is off the server has no findings, and a failed read of it
        // must not hide the ranges, so only a sign-out stops here.
        if (!match.ok && match.status === 401) return { kind: "signedOut" };
        return { kind: "ready", candidates: candidatesOf(ranges.body.revision, ranges.body.segments, match.ok ? match.body.findings : []) };
      } catch {
        return { kind: "unavailable" };
      }
    },
    async exclude(documentId, target, reason, text) {
      try {
        const result = await createApi(options)("work.report-exclusions.post", { params: { documentId }, query: undefined, body: { target, reason, text } });
        return outcomeOf(result, 201);
      } catch {
        return "unconfirmed";
      }
    },
    async restore(documentId, exclusionId, text) {
      try {
        const result = await createApi(options)("work.report-exclusion-restore.post", { params: { documentId, exclusionId }, query: undefined, body: { text } });
        return outcomeOf(result, 200);
      } catch {
        return "unconfirmed";
      }
    },
  };
}

export const defaultExclusionsPort: ExclusionsPort = exclusionsPort();
