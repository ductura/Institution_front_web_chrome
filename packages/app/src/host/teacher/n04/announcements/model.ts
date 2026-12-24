// NF-N-OBJAVA-WEB: the teacher's "Nova objava". Pure rules (the draft, its problems, the group choice) and the
// port to the server. The state changes only after the server confirmed (B-6): a 201 with the contract's body is
// "posted"; anything that does not prove it is told apart (signed out, refused, not found, unknown) and the
// text is kept, never retried on its own. Posting the same text again repeats the same `requestKey`.
import { createApi } from "../../../../../../../src/client/api";
import { answerWithKey, releaseShown } from "../../../shared/actions/request-key";
import { announcementOf, MAX_BODY, MAX_TITLE, type Announcement } from "../../../student/courses/announcements";

export type Draft = { readonly title: string; readonly body: string; /** "": the whole course; else a group id. */ readonly groupId: string };
export const EMPTY_DRAFT: Draft = { title: "", body: "", groupId: "" };

export type Problem = "needTitle" | "titleTooLong" | "needBody" | "bodyTooLong" | "badChars" | "needGroup";

export type Group = { readonly id: string; readonly name: string };

// The contract refuses NUL and lone surrogates; they are caught here so no request is made for them.
const BAD = /\u0000|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/u;

/** The first thing wrong with the draft, or null. `groupRequired`: the page is a group's and a group was not chosen. */
export function problemOf(draft: Draft, groupRequired = false): Problem | null {
  const title = draft.title.trim();
  const body = draft.body.trim();
  if (title === "") return "needTitle";
  if ([...title].length > MAX_TITLE) return "titleTooLong";
  if (body === "") return "needBody";
  if ([...body].length > MAX_BODY) return "bodyTooLong";
  if (BAD.test(title) || BAD.test(body)) return "badChars";
  if (groupRequired && draft.groupId === "") return "needGroup";
  return null;
}

/** What is sent: trimmed text; the whole course carries no groupId. */
export function bodyOf(draft: Draft): { title: string; body: string; groupId?: string } {
  return { title: draft.title.trim(), body: draft.body.trim(), ...(draft.groupId === "" ? {} : { groupId: draft.groupId }) };
}

/** The groups in alphabetical order (Croatian collation), as every list of people or groups is. */
export function sortedGroups(groups: readonly Group[]): Group[] {
  return [...groups].sort((a, b) => a.name.localeCompare(b.name, "hr"));
}

export type PostOutcome =
  | { readonly kind: "posted"; readonly announcement: Announcement }
  /** `unconfirmed`: this one was not posted, but an earlier attempt with the same content may have been. */
  | { readonly kind: "signedOut" | "forbidden" | "invalid" | "notFound"; readonly unconfirmed?: true }
  | { readonly kind: "unknown" };

export type AnnouncementsPort = {
  /** `shown`: the announcements on screen when the teacher pressed send, so an answer about one of them is known as a repeat. */
  readonly post: (courseId: string, draft: Draft, shown?: ReadonlySet<string>) => Promise<PostOutcome>;
  /** The groups of the course; null when they cannot be read (the page then offers the whole course only). */
  readonly groups: (courseId: string) => Promise<readonly Group[] | null>;
};

const announced = (body: unknown) => announcementOf((body as { announcement?: unknown } | null)?.announcement);

type Content = ReturnType<typeof bodyOf>;

/** Whether a draft says exactly what one of these announcements says, to the same recipients. */
export const saysOneOf = (draft: Draft, contents: readonly Content[]): boolean => {
  const mine = bodyOf(draft);
  return contents.some((one) => one.title === mine.title && one.body === mine.body && one.groupId === mine.groupId);
};

const operation = (courseId: string) => `teacher.course-announcements.post:${courseId}`;

/** The list was read again: an announcement whose answer was lost and that is now in it is known to be posted. Gives back what was settled this way. */
export function releasePosted(courseId: string, announcements: readonly Announcement[]): Content[] {
  return releaseShown(operation(courseId), announcements.map(({ announcementId, title, body, groupId }) =>
    ({ id: announcementId, content: { title, body, ...(groupId === null ? {} : { groupId }) } })));
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const serverPort: AnnouncementsPort = {
  async post(courseId, draft, shown) {
    const content = bodyOf(draft);
    const write = (requestKey: string) =>
      createApi()("teacher.course-announcements.post", { params: { courseId }, query: undefined, body: { ...content, requestKey } });
    try {
      const result = await answerWithKey<Awaited<ReturnType<typeof write>>>(operation(courseId), content, write, {
        expected: (answer) => announced(answer.body) !== null,
        ...(shown === undefined ? {} : { shown: { ids: shown, idOf: (answer) => announced(answer.body)?.announcementId } }),
      });
      if (!result.ok) {
        const earlier = result.unconfirmed ? { unconfirmed: true as const } : {};
        if (result.status === 401) return { kind: "signedOut", ...earlier };
        if (result.status === 403) return { kind: "forbidden", ...earlier };
        if (result.status === 404) return { kind: "notFound", ...earlier };
        return [400, 413, 415, 422].includes(result.status) ? { kind: "invalid", ...earlier } : { kind: "unknown" };
      }
      const announcement = announced(result.body);
      return announcement === null ? { kind: "unknown" } : { kind: "posted", announcement };
    } catch {
      return { kind: "unknown" };
    }
  },
  async groups(courseId) {
    try {
      const result = await createApi()("institution.course-groups.get", { params: { courseId }, query: undefined, body: undefined });
      if (!result.ok) return null;
      return result.body.groups.filter((g) => UUID.test(g.id)).map((g) => ({ id: g.id.toLowerCase(), name: g.name }));
    } catch {
      return null;
    }
  },
};
