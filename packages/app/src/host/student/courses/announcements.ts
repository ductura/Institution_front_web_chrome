// NF-N-OBJAVA-WEB: the course announcements (teacher.course-announcements.get/post, student.course-announcements.get)
// through createApi only. A page that is not the contract's envelope is "unavailable", never an empty list; one item of
// another shape is skipped, so one bad row never empties the page. Nothing here ranks, colours or counts anything.
import { createApi } from "../../../../../../src/client/api";

export const MAX_TITLE = 120;
export const MAX_BODY = 4000;
export const MAX_PAGE = 50;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

export type Announcement = {
  readonly announcementId: string;
  /** null: the whole course; else the group the announcement is for. */
  readonly groupId: string | null;
  readonly title: string;
  readonly body: string;
  readonly createdAt: string;
  /** The earlier announcement this one corrects, else null. */
  readonly correctsId: string | null;
};

export type AnnouncementPage = { readonly announcements: readonly Announcement[]; readonly nextBefore: string | null };

export type AnnouncementsRead =
  | { readonly kind: "ready"; readonly page: AnnouncementPage }
  | { readonly kind: "signedOut" | "denied" | "unavailable" };

const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);
const isInstant = (v: unknown): v is string => typeof v === "string" && INSTANT.test(v) && Number.isFinite(Date.parse(v));
const nullableUuid = (v: unknown): string | null | undefined => (v === null ? null : isUuid(v) ? v.toLowerCase() : undefined);

/** One announcement of the contract's shape, or null. */
export function announcementOf(raw: unknown): Announcement | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const groupId = nullableUuid(r.groupId);
  const correctsId = nullableUuid(r.correctsId);
  if (!isUuid(r.announcementId) || groupId === undefined || correctsId === undefined || !isInstant(r.createdAt)) return null;
  if (typeof r.title !== "string" || r.title === "" || [...r.title].length > MAX_TITLE) return null;
  if (typeof r.body !== "string" || r.body === "" || [...r.body].length > MAX_BODY) return null;
  return { announcementId: r.announcementId.toLowerCase(), groupId, title: r.title, body: r.body, createdAt: r.createdAt, correctsId };
}

/** A page of the contract (`announcements`, `nextBefore`), or null when it is not one. */
export function pageOf(body: unknown): AnnouncementPage | null {
  if (typeof body !== "object" || body === null || Array.isArray(body)) return null;
  const b = body as { announcements?: unknown; nextBefore?: unknown };
  if (!Array.isArray(b.announcements) || b.announcements.length > MAX_PAGE) return null;
  const next = b.nextBefore;
  if (!(next === null || next === undefined || isUuid(next))) return null;
  const announcements = b.announcements.map(announcementOf).filter((a): a is Announcement => a !== null);
  return { announcements, nextBefore: typeof next === "string" ? next.toLowerCase() : null };
}

export type AnnouncementsReadCall = (id: "teacher.course-announcements.get" | "student.course-announcements.get", input: {
  params: { courseId: string }; query: { before?: string }; body: undefined;
}) => Promise<{ ok: boolean; status: number; body?: unknown }>;

/** The read of one page by the role's own route. Never throws. */
export async function readAnnouncements(
  role: "teacher" | "student", courseId: string, before?: string, call?: AnnouncementsReadCall,
): Promise<AnnouncementsRead> {
  if (courseId === "") return { kind: "unavailable" };
  try {
    const result = await (call ?? (createApi() as unknown as AnnouncementsReadCall))(role === "teacher" ? "teacher.course-announcements.get" : "student.course-announcements.get", {
      params: { courseId }, query: before === undefined ? {} : { before }, body: undefined,
    });
    if (!result.ok) return { kind: result.status === 401 ? "signedOut" : result.status === 403 ? "denied" : "unavailable" };
    const page = pageOf(result.body);
    return page === null ? { kind: "unavailable" } : { kind: "ready", page };
  } catch {
    return { kind: "unavailable" };
  }
}

/** Older pages are appended; an announcement already shown (the same id) is never shown twice. */
export function appendPage(shown: readonly Announcement[], older: readonly Announcement[]): Announcement[] {
  const seen = new Set(shown.map((a) => a.announcementId));
  return [...shown, ...older.filter((a) => !seen.has(a.announcementId))];
}
