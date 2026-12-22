// NF-A-UVOZ-NASTAVNIKA-WEB: the teacher import over the contract (only ApiOperationId routes, one attempt per call).
import { createApi, type ApiOptions, type ApiResult } from "@/client/api";

import { settleWrite } from "../../../shared/actions/write-outcome";

type Preview = Extract<ApiResult<"institution.teacher-imports.post">, { ok: true }>["body"];
type Confirmed = Extract<ApiResult<"institution.teacher-import-confirm.post">, { ok: true }>["body"];

export type TeacherPreview = Preview;
export type TeacherImportResult = Confirmed;

/** "notFound" = 404 (unknown or foreign import); "expired" = 410. */
export type Failure = "signedOut" | "denied" | "notFound" | "expired" | "unavailable";
export type Outcome<T> = { kind: "ok"; value: T } | { kind: Failure };
/** The server's limit for the list (contract: maxLength of `csv`). */
export const CSV_MAX_LENGTH = 200000;
/** Why the server refused the list itself (422); the codes are the contract's. */
export type Rejection = "columns" | "tooManyRows" | "malformed" | "invalid";
export type PreviewOutcome = Outcome<TeacherPreview> | { kind: "rejected"; reason: Rejection };

const failure = (status: number): Failure =>
  status === 401 ? "signedOut" : status === 403 ? "denied" : status === 404 ? "notFound" : status === 410 ? "expired" : "unavailable";

const rejection = (code: string): Rejection =>
  code === "roster_columns_missing" ? "columns" : code === "roster_too_many_rows" ? "tooManyRows" : code === "roster_malformed" ? "malformed" : "invalid";

/** Preview of the list; nobody is imported by this call. */
export async function previewTeachers(csv: string, options?: ApiOptions): Promise<PreviewOutcome> {
  if (csv.trim() === "" || csv.length > CSV_MAX_LENGTH) return { kind: "rejected", reason: "invalid" };
  try {
    const call = createApi(options);
    const answer = await call("institution.teacher-imports.post", { params: undefined, query: undefined, body: { csv } });
    if (answer.ok) return { kind: "ok", value: answer.body };
    return answer.status === 422 ? { kind: "rejected", reason: rejection(answer.code) } : { kind: failure(answer.status) };
  } catch {
    return { kind: "unavailable" };
  }
}

/** Confirms a preview the administrator has seen. */
export async function confirmTeachers(importId: string, options?: ApiOptions): Promise<Outcome<TeacherImportResult>> {
  // 410 is an expired preview: the server gives it before it imports anyone.
  const outcome = await settleWrite(() => createApi(options)("institution.teacher-import-confirm.post", { params: { importId }, query: undefined, body: {} }), { notWrittenAt: [410] });
  if (outcome.kind === "done") return { kind: "ok", value: outcome.result.body };
  return { kind: outcome.kind === "refused" ? failure(outcome.status) : "unavailable" };
}
