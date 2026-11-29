// S-08 (Ductus#2059): "Kod potvrde", the code the server issues and stores with a signed receipt
// (student.submission-confirmation-code.get, teacher.submission-confirmation-code.get). Read here and only here;
// the browser never makes a code up (the J-02 package derives its own, this one is the server's).
import type { createApi } from "./api";

type Call = ReturnType<typeof createApi>;

/** 16 characters in 4 groups, without I, L, O and U (the contract's pattern). */
const SHAPE = /^[0-9A-HJKMNP-TV-Z]{4}(-[0-9A-HJKMNP-TV-Z]{4}){3}$/;

/** `code` is null before the receipt is bound (K3, "čeka potpis") and when the read failed; both show no row. */
export type ConfirmationCodeRead = { readonly kind: "ok"; readonly code: string | null } | { readonly kind: "unavailable" };

function codeOf(answer: { ok: boolean; body?: unknown }): ConfirmationCodeRead {
  if (!answer.ok) return { kind: "unavailable" };
  const code = (answer.body as { code?: unknown } | undefined)?.code;
  if (code === null) return { kind: "ok", code: null };
  // A value that is not in the contract's shape is no code: never shown.
  return typeof code === "string" && SHAPE.test(code) ? { kind: "ok", code } : { kind: "unavailable" };
}

export async function readStudentConfirmationCode(call: Call, assignmentId: string): Promise<ConfirmationCodeRead> {
  try {
    return codeOf(await call("student.submission-confirmation-code.get", { params: { assignmentId }, query: undefined, body: undefined }));
  } catch {
    return { kind: "unavailable" };
  }
}

export async function readTeacherConfirmationCode(call: Call, assignmentId: string, studentId: string): Promise<ConfirmationCodeRead> {
  try {
    return codeOf(await call("teacher.submission-confirmation-code.get", { params: { assignmentId, studentId }, query: undefined, body: undefined }));
  } catch {
    return { kind: "unavailable" };
  }
}
