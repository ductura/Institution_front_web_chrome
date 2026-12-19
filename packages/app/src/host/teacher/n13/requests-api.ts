// Pure rules of the teacher's inbox of requests (NF-S-PRODULJ-NAST-WEB). Only open requests are listed, oldest
// first as the server gives them: never ordered or counted by student (PRODUCT §5), and the count is of the one
// assignment. The reads and the decision go through src/client/deadline-requests.ts; no network call here.
import type { DecisionOutcome, DeadlineRequest } from "../../../../../../src/client/deadline-requests";
import { n13Messages } from "./messages.hr";
import type { Note } from "./model";

const text = n13Messages.requests;

/** What the page knows of the requests: null while unread, "unavailable" when the read failed (never "none"). */
export type RequestsRead = readonly DeadlineRequest[] | "unavailable" | null;

/** The open (pending) requests, in the server's order. */
export function openRequests(requests: readonly DeadlineRequest[]): readonly DeadlineRequest[] {
  return requests.filter((r) => r.state === "pending");
}

export function kindText(request: Pick<DeadlineRequest, "kind">): string {
  return request.kind === "extension" ? text.kindExtension : text.kindLate;
}

/** What the page says after a decision: a success only from the server's answer (B-6). */
export function decisionNote(outcome: DecisionOutcome): Note | null {
  switch (outcome.kind) {
    case "odluceno": {
      const r = outcome.request;
      if (r.state === "declined") return { tone: "status", bold: text.declined, rest: text.declinedRest };
      return r.kind === "late_exception"
        ? { tone: "status", bold: text.approvedLate, rest: text.approvedLateRest }
        : { tone: "status", bold: text.approved, rest: text.approvedRest };
    }
    case "greska":
      if (outcome.code === "already_decided") return { tone: "status", bold: text.alreadyDecided, rest: text.alreadyDecidedRest };
      if (outcome.code === "not_found") return { tone: "alert", bold: text.notFound, rest: null };
      return { tone: "alert", bold: text.refused, rest: text.refusedRest };
    case "nepoznato":
      return { tone: "alert", bold: text.unknown, rest: null };
    default:
      return null;
  }
}

/** Whether the page must read again after this outcome (the list changed, or may have). */
export function changesLists(outcome: DecisionOutcome): boolean {
  return outcome.kind === "odluceno" || (outcome.kind === "greska" && outcome.code === "already_decided");
}
