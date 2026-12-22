// NF-A-OBAVIJEST-WEB: the administrator's notice to the institution, over the contract extract
// (src/client/migration-contracts.generated.json):
//   notifications.institution-announcements.post -> 200 { announcementId, recipientCount, emailSentCount, createdAt }
// The extract has no preview of recipients and no list of what was sent (the list route is the recipient's inbox),
// so the page counts recipients only from what the server answers after sending and lists what this session sent.
import { createApi, type ApiOptions, type ApiResult, type Input } from "@/client/api";
import { answerWithKey } from "../../shared/actions/request-key";

export const TITLE_MAX = 120;
export const BODY_MAX = 4000;
export const STUDY_YEARS = [1, 2, 3, 4, 5, 6, 7, 8] as const;

export type Audience =
  | { readonly kind: "teachers" }
  | { readonly kind: "students" }
  | { readonly kind: "study_year"; readonly studyYear: number }
  | { readonly kind: "course"; readonly courseId: string };

export type Draft = { readonly audience: Audience; readonly title: string; readonly body: string };
export type DraftProblem = "audience" | "titleEmpty" | "titleLong" | "bodyEmpty" | "bodyLong" | "characters";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** The contract's text pattern: code points only, no NUL, no lone surrogate. */
const CLEAN = /^(?:[\uD800-\uDBFF][\uDC00-\uDFFF]|[^\u0000\uD800-\uDFFF])+$/;
const length = (text: string): number => [...text].length;

/** What is wrong with the draft, before anything is sent; the same limits as the contract. */
export function draftProblems(draft: Draft): DraftProblem[] {
  const out: DraftProblem[] = [];
  const { audience } = draft;
  if (audience.kind === "study_year" && !STUDY_YEARS.includes(audience.studyYear as never)) out.push("audience");
  if (audience.kind === "course" && !UUID.test(audience.courseId)) out.push("audience");
  const title = draft.title.trim();
  const body = draft.body.trim();
  if (title === "") out.push("titleEmpty");
  else if (length(title) > TITLE_MAX) out.push("titleLong");
  if (body === "") out.push("bodyEmpty");
  else if (length(body) > BODY_MAX) out.push("bodyLong");
  if ((title !== "" && !CLEAN.test(title)) || (body !== "" && !CLEAN.test(body))) out.push("characters");
  return out;
}

type Body = Input<"notifications.institution-announcements.post">["body"];
function wireBody(draft: Draft): Body {
  const text = { title: draft.title.trim(), body: draft.body.trim() };
  const { audience } = draft;
  switch (audience.kind) {
    case "teachers": return { audience: "teachers", ...text };
    case "students": return { audience: "students", ...text };
    case "study_year": return { audience: "study_year", studyYear: audience.studyYear, ...text };
    case "course": return { audience: "course", courseId: audience.courseId, ...text };
  }
}

export type Sent = {
  readonly announcementId: string;
  readonly recipientCount: number;
  readonly emailSentCount: number;
  /** The server does not know how many e-mails went out; `emailSentCount` is then 0 and says nothing. */
  readonly emailCountUnknown?: true;
  readonly createdAt: string;
};

export type SendOutcome =
  | { readonly kind: "sent"; readonly sent: Sent }
  // `unconfirmed`: this one was not sent, but an earlier attempt with the same content may have been.
  | { readonly kind: "invalid"; readonly unconfirmed?: true } // 400, 413, 415, 422
  | { readonly kind: "signedOut"; readonly unconfirmed?: true } // 401
  | { readonly kind: "denied"; readonly unconfirmed?: true } // 403
  | { readonly kind: "unknown" }; // anything else: it may or may not have been sent; the page does not retry it

/**
 * Sends one notice, once. An answer that does not prove the outcome is "unknown": the page never sends again
 * by itself, and when the administrator does, the same notice repeats its `requestKey`, so no one gets it twice.
 * `shown`: the notices the page lists as sent; an answer about one of them is a repeat, not this notice.
 */
export async function sendAnnouncement(draft: Draft, options: ApiOptions = {}, shown?: ReadonlySet<string>): Promise<SendOutcome> {
  if (draftProblems(draft).length > 0) return { kind: "invalid" };
  const body = wireBody(draft);
  let result: ApiResult<"notifications.institution-announcements.post"> & { unconfirmed?: true };
  try {
    result = await answerWithKey("notifications.institution-announcements.post", body, (requestKey) =>
      createApi(options)("notifications.institution-announcements.post", { params: undefined, query: undefined, body: { ...body, requestKey } }),
    shown === undefined ? undefined : { shown: { ids: shown, idOf: (answer) => answer.body.announcementId } });
  } catch {
    return { kind: "unknown" };
  }
  if (result.ok) {
    const { announcementId, recipientCount, emailSentCount, createdAt } = result.body;
    const emailCountUnknown = (result.body as { emailCountUnknown?: unknown }).emailCountUnknown === true;
    return { kind: "sent", sent: { announcementId, recipientCount, emailSentCount, ...(emailCountUnknown ? { emailCountUnknown } : {}), createdAt } };
  }
  const earlier = result.unconfirmed ? { unconfirmed: true as const } : {};
  if (result.status === 401) return { kind: "signedOut", ...earlier };
  if (result.status === 403) return { kind: "denied", ...earlier };
  return [400, 413, 415, 422].includes(result.status) ? { kind: "invalid", ...earlier } : { kind: "unknown" };
}

/** One row of "sent in this session": the server keeps no list of the administrator's sent notices. */
export type SentRow = Sent & { readonly audience: Audience; readonly title: string };
