/**
 * Legal holds (WEB-1301, M10.3, M10.7; server shape since LOK-WEB-4, openapi v1). The
 * administrator reads the active holds, places one on a subject (a work, a student or an
 * assignment, named by its id) with a case reference, and releases one with a reason.
 * The server lists released holds too, given apart: only their withheld items are still read. It names who
 * placed a hold only by an internal id, which the page never shows. The server refuses the
 * release of a hold by the person who placed it (403), so a denied release may mean that.
 */

import { createApi, type ApiOptions, type ApiResult } from "./api";
import { sendWithKey } from "../../packages/app/src/host/shared/actions/request-key";
import { settleWrite, whyAfterUnknown, type AfterUnknown } from "../../packages/app/src/host/shared/actions/write-outcome";

type ListBody = Extract<ApiResult<"institution.legal-holds.get">, { ok: true }>["body"];
type WireHold = ListBody["holds"][number];
export type LegalHoldSubjectType = WireHold["subjectType"];

/** One hold as the page shows it. */
export type LegalHoldRow = {
  readonly id: string;
  readonly subjectType: LegalHoldSubjectType;
  readonly subjectId: string;
  readonly caseReference: string;
  readonly placedAt: string;
};

export type FailedKind = "signedOut" | "denied" | "unavailable";
export type LegalHoldsOutcome = { kind: "ok"; holds: readonly LegalHoldRow[]; released: readonly LegalHoldRow[] } | { kind: FailedKind };
/**
 * `invalid`: the server refused the values (422); `stale`: the hold is gone or already released
 * (404, 409 on release); `missingSubject`: the institution has no such subject (404 on place);
 * `unknown`: no answer says whether the server wrote it (a broken connection, 5xx);
 * with `why`, this request was refused but an earlier one with the same key may have been written.
 */
export type LegalHoldActionOutcome = { kind: "ok" } | { kind: FailedKind | "invalid" | "stale" | "missingSubject" } | { kind: "unknown"; why?: AfterUnknown };

function failed(status: number): FailedKind {
  if (status === 401) return "signedOut";
  return status === 403 ? "denied" : "unavailable";
}

/** A hold twice, or a release time without who released it (or the reverse), is an answer the page does not trust. */
const consistent = (holds: readonly WireHold[]): boolean =>
  new Set(holds.map((h) => h.holdId)).size === holds.length && holds.every((h) => (h.releasedAt === null) === (h.releasedBy === null));

const toRow = (h: WireHold): LegalHoldRow => ({
  id: h.holdId, subjectType: h.subjectType, subjectId: h.subjectId, caseReference: h.caseReference, placedAt: h.placedAt,
});

export async function fetchLegalHolds(options: ApiOptions = {}): Promise<LegalHoldsOutcome> {
  let result: ApiResult<"institution.legal-holds.get">;
  try {
    result = await createApi(options)("institution.legal-holds.get", { params: undefined, query: undefined, body: undefined });
  } catch {
    return { kind: "unavailable" };
  }
  if (!result.ok) return { kind: failed(result.status) };
  if (!consistent(result.body.holds)) return { kind: "unavailable" };
  const { holds } = result.body;
  return { kind: "ok", holds: holds.filter((h) => h.releasedAt === null).map(toRow), released: holds.filter((h) => h.releasedAt !== null).map(toRow) };
}

function actionFailure({ status, code }: { status: number; code: string }, notFound: "stale" | "missingSubject"): LegalHoldActionOutcome {
  // client_rejected: the client refused the input before sending; any other 0 is an answer nobody could read.
  if (code === "client_rejected" || status === 422) return { kind: "invalid" };
  if (status === 404) return { kind: notFound };
  if (status === 409) return { kind: "stale" };
  return { kind: failed(status) };
}

/**
 * Places a hold; the subject id and the case reference are trimmed and sent as they are. The same values
 * sent again after an unknown outcome carry the same request key, so the server places one hold.
 */
export async function placeLegalHold(
  input: { subjectType: LegalHoldSubjectType; subjectId: string; caseReference: string },
  options: ApiOptions = {},
): Promise<LegalHoldActionOutcome> {
  const content = { subjectType: input.subjectType, subjectId: input.subjectId.trim(), caseReference: input.caseReference.trim() };
  const outcome = await sendWithKey("institution.legal-holds.post", content, (requestKey) =>
    createApi(options)("institution.legal-holds.post", { params: undefined, query: undefined, body: { ...content, requestKey } }));
  if (outcome.kind === "done") return { kind: "ok" };
  if (outcome.kind === "unconfirmed") return { kind: "unknown" };
  const why = whyAfterUnknown(outcome);
  return why === undefined ? actionFailure(outcome, "missingSubject") : { kind: "unknown", why };
}

/** Releases the hold `id` with a reason. */
export async function releaseLegalHold(id: string, reason: string, options: ApiOptions = {}): Promise<LegalHoldActionOutcome> {
  const outcome = await settleWrite(() => createApi(options)("institution.legal-hold-release.post", {
    params: { holdId: id }, query: undefined, body: { reason: reason.trim() },
  }));
  if (outcome.kind === "done") return { kind: "ok" };
  return outcome.kind === "unconfirmed" ? { kind: "unknown" } : actionFailure(outcome, "stale");
}
