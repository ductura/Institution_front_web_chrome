// WEB-LEKTA-ZAHTJEV-GUMB: puts an institution without a rule profile on the waiting list, open to every signed-in person.
//   lekta.faculty-requests.post { facultyName, studyName? } -> 204.
// Only institution and study names go over the wire, never a person. A refusal or a wrong shape is never read as "sent".
// ARH-S9b: it goes with a requestKey, so the same request after a lost answer is written once.
import { createApi, type ApiOptions } from "@/client/api";
import { sendWithKey } from "../../shared/actions/request-key";

export type SendOutcome = { readonly kind: "sent" | "signedOut" | "invalid" | "tooMany" | "unconfirmed" | "unavailable" };

// The server's own rule for a name: 1..160 characters, not blank, no control or bidi characters, no "@".
const NAME = /^(?=[\s\S]*\S)(?:[\uD800-\uDBFF][\uDC00-\uDFFF]|[^\u0000-\u001f\u007f-\u009f​-‏‪-‮⁠-⁩﻿@\uD800-\uDFFF]){1,160}(?![\s\S])/;
export const isRequestName = (value: string): boolean => NAME.test(value);

export async function sendFacultyRequest(facultyName: string, options?: ApiOptions): Promise<SendOutcome> {
  if (!isRequestName(facultyName)) return { kind: "invalid" };
  const body = { facultyName, studyName: null };
  const out = await sendWithKey("lekta.faculty-requests.post", body, (requestKey) =>
    createApi(options)("lekta.faculty-requests.post", { params: undefined, query: undefined, body: { ...body, requestKey } }));
  if (out.kind === "done") return { kind: "sent" };
  // A refusal after a lost answer does not say whether the first request was recorded; only 401 keeps its own text.
  if (out.kind === "unconfirmed" || (out.unconfirmed && out.status !== 401)) return { kind: "unconfirmed" };
  if (out.status === 401) return { kind: "signedOut" };
  if (out.status === 422) return { kind: "invalid" };
  if (out.status === 429) return { kind: "tooMany" };
  return { kind: "unavailable" };
}
