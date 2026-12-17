// WEB-LEKTA-ZAHTJEV-GUMB: the two routes of the waiting list for institutions without a rule profile.
//   lekta.faculty-requests.post { facultyName, studyName? } -> 204, and
//   app-admin.lekta-faculty-requests.get -> 200 { requests: [{ facultyName, studyName, requestCount, firstRequestedOn, lastRequestedOn }] }.
// Only institution and study names go over the wire, never a person. A refusal or a wrong shape is never read as "sent".
import { createApi, type ApiOptions } from "@/client/api";

export type SendOutcome = { readonly kind: "sent" | "signedOut" | "invalid" | "tooMany" | "unavailable" };

export type FacultyRequest = {
  readonly facultyName: string;
  readonly studyName: string | null;
  readonly requestCount: number;
  readonly firstRequestedOn: string;
  readonly lastRequestedOn: string;
};
export type ListOutcome =
  | { readonly kind: "ready"; readonly requests: readonly FacultyRequest[] }
  | { readonly kind: "signedOut" | "denied" | "unavailable" };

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

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const text = (v: unknown): v is string => typeof v === "string" && v.length >= 1 && v.length <= 320;

export function parseFacultyRequests(body: unknown): readonly FacultyRequest[] | null {
  if (typeof body !== "object" || body === null || !Array.isArray((body as { requests?: unknown }).requests)) return null;
  const out: FacultyRequest[] = [];
  for (const item of (body as { requests: unknown[] }).requests) {
    if (typeof item !== "object" || item === null) return null;
    const o = item as Record<string, unknown>;
    if (!text(o.facultyName) || !(o.studyName === null || text(o.studyName))) return null;
    if (typeof o.requestCount !== "number" || !Number.isInteger(o.requestCount) || o.requestCount < 1) return null;
    if (typeof o.firstRequestedOn !== "string" || !DAY.test(o.firstRequestedOn)) return null;
    if (typeof o.lastRequestedOn !== "string" || !DAY.test(o.lastRequestedOn)) return null;
    out.push({ facultyName: o.facultyName, studyName: o.studyName, requestCount: o.requestCount, firstRequestedOn: o.firstRequestedOn, lastRequestedOn: o.lastRequestedOn });
  }
  return out;
}

export async function readFacultyRequests(options?: ApiOptions): Promise<ListOutcome> {
  try {
    const answer = await createApi(options)("app-admin.lekta-faculty-requests.get", { params: undefined, query: {}, body: undefined });
    if (answer.ok) {
      const requests = parseFacultyRequests(answer.body);
      return requests === null ? { kind: "unavailable" } : { kind: "ready", requests };
    }
    if (answer.status === 401) return { kind: "signedOut" };
    if (answer.status === 403) return { kind: "denied" };
  } catch {
    return { kind: "unavailable" };
  }
  return { kind: "unavailable" };
}
