// NF-N-OBRAZ-WEB: teacher.assessment-publication.post through the shared client. A state is shown only from an
// answer that proves it (B-6): the answer must repeat what was sent.
import type { ApiResult } from "@/client/api";
import { answerWithKey } from "../../../shared/actions/request-key";
import type { Call } from "./port";
import type { PublicationInput } from "./publication-model";
import { publicationOrder } from "./publication-order";

export type Published = { readonly kind: "published"; readonly id: string; readonly publishedAt: string; readonly replaces: string | null };
/**
 * `unavailable`: nothing was published. The kind `unconfirmed`: the publication may have reached the student, and the
 * page must not say it did not. The flag `unconfirmed`: this attempt was refused, but an earlier one may be published.
 */
export type PublishFailure = {
  readonly kind: "conflict" | "invalid" | "signedOut" | "notFound" | "unavailable" | "unconfirmed"; readonly unconfirmed?: true;
};
export type PublishAnswer = Published | PublishFailure;

const beside = (list: PublicationInput["criterionExplanations"] = []) =>
  JSON.stringify(list.map((e) => [e.criterionId, e.explanation, e.notApplicable]).sort());

type Stored = Extract<ApiResult<"teacher.assessment-publication.post">, { ok: true }>["body"];
const proves = (b: Stored, input: PublicationInput): boolean =>
  b.rubricVersion === input.rubricVersion && b.feedback === input.feedback
  && beside(b.criterionExplanations) === beside(input.criterionExplanations)
  && b.selectedLevels.length === input.selectedLevels.length
  && b.selectedLevels.every((l, i) => l.criterionId === input.selectedLevels[i]?.criterionId && l.level === input.selectedLevels[i]?.level)
  && Number.isFinite(Date.parse(b.publishedAt)) && typeof b.id === "string" && b.id !== "";

function failureOf(status: number, code: string): PublishFailure["kind"] {
  switch (status) {
    case 401: return "signedOut";
    case 403: case 404: return "notFound";
    case 409: return "conflict";
    case 400: case 413: case 415: case 422: return "invalid";
    // After an attempt whose outcome is unknown `answerWithKey` throws instead, so this one says nothing was published.
    case 429: return "unavailable";
    default: return code === "client_rejected" ? "invalid" : "unconfirmed";
  }
}

/** Sent again after a lost or unproven answer it repeats the same `requestKey`, so one press never publishes twice.
 *  `expectedSubmissionId`: the submission the teacher had on screen, null when the work was shown as not submitted (ARH-C1). */
export async function publishAssessment(call: Call, documentId: string, input: PublicationInput, expectedSubmissionId: string | null): Promise<PublishAnswer> {
  try {
    const content = { rubricVersion: input.rubricVersion, selectedLevels: [...input.selectedLevels], feedback: input.feedback, expectedSubmissionId,
      ...(input.criterionExplanations && { criterionExplanations: [...input.criterionExplanations] }),
      ...(input.unassessedConfirmed !== undefined && { unassessedConfirmed: input.unassessedConfirmed }) };
    const keyed = { ...content, order: publicationOrder(documentId, JSON.stringify(content)) };
    const result = await answerWithKey(`teacher.assessment-publication.post:${documentId}`, keyed, (requestKey) =>
      call("teacher.assessment-publication.post", { params: { documentId }, query: undefined, body: { ...content, requestKey } }),
    { expected: (answer) => proves(answer.body, input) });
    if (result.ok) {
      const b = result.body;
      return proves(b, input) ? { kind: "published", id: b.id, publishedAt: b.publishedAt, replaces: b.replaces } : { kind: "unconfirmed" };
    }
    return { kind: failureOf(result.status, result.code), ...(result.unconfirmed && { unconfirmed: true }) };
  } catch {
    return { kind: "unconfirmed" };
  }
}
