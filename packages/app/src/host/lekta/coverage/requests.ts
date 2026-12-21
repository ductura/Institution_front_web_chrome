// WEB-LEKTA-ZAHTJEV-GUMB: puts an institution without a rule profile on the waiting list, open to every signed-in person.
//   lekta.faculty-requests.post { facultyName, studyName? } -> 204.
// Only institution and study names go over the wire, never a person. A refusal or a wrong shape is never read as "sent".
import { createApi, type ApiOptions } from "@/client/api";

export type SendOutcome = { readonly kind: "sent" | "signedOut" | "invalid" | "tooMany" | "unavailable" };

// The server's own rule for a name: 1..160 characters, not blank, no control or bidi characters, no "@".
const NAME = /^(?=[\s\S]*\S)(?:[\uD800-\uDBFF][\uDC00-\uDFFF]|[^\u0000-\u001f\u007f-\u009f​-‏‪-‮⁠-⁩﻿@\uD800-\uDFFF]){1,160}(?![\s\S])/;
export const isRequestName = (value: string): boolean => NAME.test(value);

export async function sendFacultyRequest(facultyName: string, options?: ApiOptions): Promise<SendOutcome> {
  if (!isRequestName(facultyName)) return { kind: "invalid" };
  try {
    const answer = await createApi(options)("lekta.faculty-requests.post", { params: undefined, query: undefined, body: { facultyName, studyName: null } });
    if (answer.ok) return { kind: "sent" };
    if (answer.status === 401) return { kind: "signedOut" };
    if (answer.status === 422) return { kind: "invalid" };
    if (answer.status === 429) return { kind: "tooMany" };
  } catch {
    return { kind: "unavailable" };
  }
  return { kind: "unavailable" };
}
