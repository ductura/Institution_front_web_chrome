// AR2.1: only requests from an opted-in caller carry the id. Neither the closed
// submission body nor the signed receipt is extended with transport metadata.
export const SUBMISSION_ATTEMPT_HEADER = "Ductura-Submission-Attempt";

export function validAttemptId(id: string): boolean {
  return typeof id === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id);
}

export function withAttempt(init: RequestInit | undefined, id: string | undefined): RequestInit | undefined {
  if (id === undefined) return init;
  const headers = new Headers(init?.headers);
  headers.set(SUBMISSION_ATTEMPT_HEADER, id);
  return { ...init, headers };
}
