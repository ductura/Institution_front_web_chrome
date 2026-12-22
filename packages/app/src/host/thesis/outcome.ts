// One reading of a failed thesis write for the forms, the mentor's decision and the student's topic. "refused" is
// said only when the server surely did not write; an answer that does not tell is "unknown", never "not written".
import { writeOutcome, type AnyAnswer } from "../shared/actions/write-outcome";

export type WriteFailure = "forbidden" | "conflict" | "notFound" | "invalid" | "signedOut" | "refused" | "unknown";

export function failureOf(answer: Extract<AnyAnswer, { ok: false }>): WriteFailure {
  switch (answer.status) {
    case 401: return "signedOut";
    case 403: return "forbidden";
    case 404: return "notFound";
    case 409: return "conflict";
    case 422: return "invalid";
    default: return writeOutcome(answer).kind === "refused" ? "refused" : "unknown";
  }
}
