// NF-N-OBRAZ-WEB: teacher.assessment-publication.post through the shared client. A state is shown only from an
// answer that proves it (B-6): the answer must repeat what was sent.
import type { Call } from "./port";
import type { PublicationInput } from "./publication-model";
import { writeOutcome } from "../../../shared/actions/write-outcome";

export type Published = { readonly kind: "published"; readonly id: string; readonly publishedAt: string; readonly replaces: string | null };
export type PublishAnswer =
  | Published
  | { readonly kind: "conflict" } | { readonly kind: "invalid" } | { readonly kind: "signedOut" }
  | { readonly kind: "notFound" } | { readonly kind: "unavailable" }
  /** The publication may have reached the student; the page must not say it did not. */
  | { readonly kind: "unconfirmed" };

/** `expectedSubmissionId`: the submission the teacher had on screen, null when the work was shown as not submitted (ARH-C1). */
export async function publishAssessment(call: Call, documentId: string, input: PublicationInput, expectedSubmissionId: string | null): Promise<PublishAnswer> {
  try {
    const result = await call("teacher.assessment-publication.post", {
      params: { documentId }, query: undefined,
      body: { rubricVersion: input.rubricVersion, selectedLevels: [...input.selectedLevels], feedback: input.feedback, expectedSubmissionId },
    });
    if (result.ok) {
      const b = result.body;
      const same = b.rubricVersion === input.rubricVersion && b.feedback === input.feedback
        && b.selectedLevels.length === input.selectedLevels.length
        && b.selectedLevels.every((l, i) => l.criterionId === input.selectedLevels[i]?.criterionId && l.level === input.selectedLevels[i]?.level);
      return same && Number.isFinite(Date.parse(b.publishedAt)) && typeof b.id === "string" && b.id !== "" ? { kind: "published", id: b.id, publishedAt: b.publishedAt, replaces: b.replaces } : { kind: "unconfirmed" };
    }
    switch (result.status) {
      case 401: return { kind: "signedOut" };
      case 403: case 404: return { kind: "notFound" };
      case 409: return { kind: "conflict" };
      case 400: case 413: case 415: case 422: return { kind: "invalid" };
      default: return result.code === "client_rejected" ? { kind: "invalid" } : { kind: writeOutcome(result).kind === "unconfirmed" ? "unconfirmed" : "unavailable" };
    }
  } catch {
    return { kind: "unconfirmed" };
  }
}
