// P-1 (NF-1, WEB-NUZ-NF1): the bell over the contract's inbox, notifications.list.get
// and notifications.read.post of the generated extract, reached only through
// createApi (no-direct-api). The contract's page is { notifications[], nextBefore }
// with five kinds; a kind the app does not know (or an item of another shape) is
// skipped, so one new kind never empties the bell (PD-9: "nepoznata vrsta se
// preskače"). The count is derived from the kept items, never trusted on its own.

import { browserTransport, createApi, type ApiOptions, type Input } from "../../../../../../src/client/api";

export const INBOX_KINDS = ["assignment_version", "deadline_reminder", "comment_posted", "submission_recorded", "course_handover"] as const;
export type InboxKind = (typeof INBOX_KINDS)[number];
/** The kind of notifications.questionnaires.list.get (SRV #1167): its own route and page, so notifications.list.get leaves it out. */
export const QUESTIONNAIRE_KIND = "questionnaire_opened" as const;
/** The kind of notifications.mentorship-opened.list.get (F4-MEN-R01): its items carry no kind, so the read stamps it. */
export const MENTORSHIP_KIND = "mentorship_opened" as const;
/** The kinds of notifications.work-events.list.get (NF-N-OBAV-SRV): what a teacher is told about the students' work. Its page carries no student name, only studentId. */
export const WORK_EVENT_KINDS = ["submission_received", "revision_sent", "mentorship_requested"] as const;
export type WorkEventKind = (typeof WORK_EVENT_KINDS)[number];
/** The kind of notifications.course-announcements.list.get (NF-N-OBJAVA-WEB): a teacher posted an announcement in a course of the student. targetId is the announcement; the line leads to the course. */
export const COURSE_ANNOUNCEMENT_KIND = "course_announcement" as const;
/** The kind of notifications.retention-warnings.list.get (NF-S-ROK-BRISANJA-SRV): 30 days before the student's own work is deleted under its retention period. The line leads to "Moja arhiva". */
export const RETENTION_WARNING_KIND = "retention_warning" as const;
/** The kind of notifications.conversation-messages.list.get (PORUKE-SRV): another member wrote in a conversation of the person. Identifiers only, no text; the line leads to the conversation. */
export const CONVERSATION_MESSAGE_KIND = "conversation_message" as const;
/** The kind of notifications.digest.list.get (POST-SRV-SAZETAK): a daily or weekly count of the unread, by group. It names no target. */
export const DIGEST_KIND = "notification_digest" as const;
export const DIGEST_GROUPS = ["rokovi", "komentari", "predaje", "poruke", "mentorstvo", "ustanova", "sustav"] as const;
export type DigestGroup = (typeof DIGEST_GROUPS)[number];
export type Digest = {
  readonly frequency: "daily" | "weekly";
  readonly periodStart: string;
  readonly unread: Readonly<Record<DigestGroup, number>>;
};
/** The kinds of notifications.grades.list.get (OC-28, OC-16): the student's grade was published or changed. No grade, points or reason; the line leads to the work. */
export const GRADE_KINDS = ["grade_published", "grade_changed"] as const;
export type GradeKind = (typeof GRADE_KINDS)[number];
export type AnyInboxKind = GradeKind | typeof DIGEST_KIND | InboxKind | typeof QUESTIONNAIRE_KIND | typeof MENTORSHIP_KIND | WorkEventKind | typeof COURSE_ANNOUNCEMENT_KIND | typeof RETENTION_WARNING_KIND | typeof CONVERSATION_MESSAGE_KIND;

export type InboxItem = {
  readonly id: string;
  readonly kind: AnyInboxKind;
  /** The assignment the notification is about (for course_handover: the course; the bell then opens "Moji kolegiji"; for questionnaire_opened: the questionnaire). */
  readonly targetId: string;
  readonly createdAt: string;
  readonly readAt: string | null;
  /** The server's archive (notifications.archive.post): when the person archived the line, else null. */
  readonly archivedAt: string | null;
  /** When a snoozed line comes back, else null. */
  readonly snoozedUntil: string | null;
  /** False when the server's page does not carry the archive fields (an older contract): the bell then offers no archive, snooze or restore for it. */
  readonly archivable: boolean;
  /** Teacher lines only: the student the line is about, when the server says so; never guessed. */
  readonly studentId: string | null;
  /** The student's name, only when the server returns one (the contract today returns none); else null and the line names no one. */
  readonly studentName: string | null;
  /** course_announcement lines only: the course the announcement is in (the line leads there), else null. */
  readonly courseId: string | null;
  /** retention_warning lines only: when the work is deleted, as the server reckoned it; absent or null elsewhere. */
  readonly deletesAt?: string | null;
  /** notification_digest lines only: what the summary counts. */
  readonly digest?: Digest;
  /** conversation_message lines only: the conversation the message is in (the line leads there); absent elsewhere. */
  readonly conversationId?: string;
};

export type InboxRead =
  | { readonly kind: "available"; readonly items: readonly InboxItem[]; readonly nextBefore: string | null }
  | { readonly kind: "signedOut" | "unavailable" };

export type InboxMark = { readonly kind: "marked" } | { readonly kind: "signedOut" | "notFound" | "unavailable" };

export type InboxAnswer = { readonly ok: true; readonly body: unknown } | { readonly ok: false; readonly status: number };

/** What the bell needs of the server; the contract transport below, a stand-in in tests. */
export type InboxTransport = {
  list: (before?: string) => Promise<InboxAnswer>;
  /** The questionnaires page (notifications.questionnaires.list.get); a stand-in may leave it out. */
  listQuestionnaires?: (before?: string) => Promise<InboxAnswer>;
  /** The mentorship-opened page (notifications.mentorship-opened.list.get); a stand-in may leave it out. */
  listMentorship?: (before?: string) => Promise<InboxAnswer>;
  /** The teacher's page (notifications.work-events.list.get); a stand-in may leave it out. */
  listWorkEvents?: (before?: string) => Promise<InboxAnswer>;
  /** The student's course announcements (notifications.course-announcements.list.get); a stand-in may leave it out. */
  listAnnouncements?: (before?: string) => Promise<InboxAnswer>;
  /** The student's retention warnings (notifications.retention-warnings.list.get); a stand-in may leave it out. */
  listRetention?: (before?: string) => Promise<InboxAnswer>;
  /** The summaries (notifications.digest.list.get); a stand-in may leave it out. */
  listDigest?: (before?: string) => Promise<InboxAnswer>;
  /** New messages in the person's conversations (notifications.conversation-messages.list.get); a stand-in may leave it out. */
  listMessages?: (before?: string) => Promise<InboxAnswer>;
  /** The student's published and changed grades (notifications.grades.list.get); a stand-in may leave it out. */
  listGrades?: (before?: string) => Promise<InboxAnswer>;
  markRead: (id: string) => Promise<InboxAnswer>;
  /** The server's archive: notifications.archive.post, restore.post, snooze.post (204 each) and muted-kinds.get/put. A stand-in may leave them out. */
  archive?: (id: string) => Promise<InboxAnswer>;
  restore?: (id: string) => Promise<InboxAnswer>;
  snooze?: (id: string, until: string) => Promise<InboxAnswer>;
  mutedKinds?: () => Promise<InboxAnswer>;
  setMutedKinds?: (kinds: readonly string[]) => Promise<InboxAnswer>;
};

export const MAX_PAGE = 50;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

const isInstant = (value: unknown): value is string => typeof value === "string" && INSTANT.test(value) && Number.isFinite(Date.parse(value));

/** One item of the page, or null when its kind is unknown or its shape is not the contract's. */
export function inboxItem(raw: unknown, kinds: readonly string[] = INBOX_KINDS): InboxItem | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.kind !== "string" || !kinds.includes(r.kind)) return null;
  if (typeof r.id !== "string" || !UUID.test(r.id) || typeof r.targetId !== "string" || !UUID.test(r.targetId)) return null;
  if (!isInstant(r.createdAt) || !(r.readAt === null || isInstant(r.readAt))) return null;
  const optional = (v: unknown) => v === undefined || v === null || isInstant(v);
  if (!optional(r.archivedAt) || !optional(r.snoozedUntil)) return null;
  // Present (even null) means the server keeps the archive of this line; the mentorship page of an older SRV has neither field.
  const archivable = r.kind !== MENTORSHIP_KIND || "archivedAt" in r || "snoozedUntil" in r;
  const studentId = typeof r.studentId === "string" && UUID.test(r.studentId) ? r.studentId.toLowerCase() : null;
  const name = typeof r.studentName === "string" ? r.studentName.trim() : "";
  const courseId = r.kind === COURSE_ANNOUNCEMENT_KIND && typeof r.courseId === "string" && UUID.test(r.courseId) ? r.courseId.toLowerCase() : null;
  // An announcement line that does not name its course would lead nowhere: skipped like any item of another shape.
  if (r.kind === COURSE_ANNOUNCEMENT_KIND && courseId === null) return null;
  // A warning without its day would say nothing: skipped like any item of another shape.
  if (r.kind === RETENTION_WARNING_KIND && !isInstant(r.deletesAt)) return null;
  const digest = r.kind === DIGEST_KIND ? digestOf(r) : undefined;
  // A summary with a count that cannot be read would tell the person something wrong: skipped like any item of another shape.
  if (digest === null) return null;
  // A message line that does not name its conversation would lead nowhere: skipped like any item of another shape.
  const conversationId = r.kind === CONVERSATION_MESSAGE_KIND && typeof r.conversationId === "string" && UUID.test(r.conversationId) ? r.conversationId.toLowerCase() : null;
  if (r.kind === CONVERSATION_MESSAGE_KIND && conversationId === null) return null;
  return {
    ...(digest === undefined ? {} : { digest }),
    ...(r.kind === RETENTION_WARNING_KIND ? { deletesAt: r.deletesAt as string } : {}),
    ...(conversationId === null ? {} : { conversationId }),
    courseId, studentId, studentName: name !== "" && name.length <= 200 ? name : null,
    id: r.id.toLowerCase(), kind: r.kind as AnyInboxKind, targetId: r.targetId.toLowerCase(), createdAt: r.createdAt, readAt: r.readAt,
    archivedAt: typeof r.archivedAt === "string" ? r.archivedAt : null, snoozedUntil: typeof r.snoozedUntil === "string" ? r.snoozedUntil : null, archivable,
  };
}

function digestOf(r: Record<string, unknown>): Digest | null {
  if ((r.frequency !== "daily" && r.frequency !== "weekly") || !isInstant(r.periodStart)) return null;
  if (typeof r.unread !== "object" || r.unread === null) return null;
  const counts = r.unread as Record<string, unknown>;
  if (!DIGEST_GROUPS.every((group) => Number.isSafeInteger(counts[group]) && (counts[group] as number) >= 0)) return null;
  return {
    frequency: r.frequency, periodStart: r.periodStart,
    unread: Object.fromEntries(DIGEST_GROUPS.map((group) => [group, counts[group] as number])) as Record<DigestGroup, number>,
  };
}

/** One page of the inbox; never throws. A page that is not the contract's envelope is "unavailable". */
export async function readInbox(transport: InboxTransport, before?: string): Promise<InboxRead> {
  return readPage(await settle(() => transport.list(before)), INBOX_KINDS);
}

/** One page of the questionnaire notifications; a transport without that route reads as an empty page. Never throws. */
export async function readQuestionnaireInbox(transport: InboxTransport, before?: string): Promise<InboxRead> {
  const list = transport.listQuestionnaires;
  if (list === undefined) return { kind: "available", items: [], nextBefore: null };
  return readPage(await settle(() => list(before)), [QUESTIONNAIRE_KIND]);
}

/**
 * One page of the teacher's notifications; a transport without that route reads as an empty page. A refusal (a student's
 * session has no such inbox: 403, 404) is "unavailable", which the bell never shows as an error. Never throws.
 */
export async function readWorkEventInbox(transport: InboxTransport, before?: string): Promise<InboxRead> {
  const list = transport.listWorkEvents;
  if (list === undefined) return { kind: "available", items: [], nextBefore: null };
  return readPage(await settle(() => list(before)), WORK_EVENT_KINDS);
}

/**
 * One page of the student's course announcements; a transport without that route reads as an empty page. A refusal
 * (a teacher's session has no such inbox) is "unavailable", which the bell never shows as an error. Never throws.
 */
export async function readAnnouncementInbox(transport: InboxTransport, before?: string): Promise<InboxRead> {
  const list = transport.listAnnouncements;
  if (list === undefined) return { kind: "available", items: [], nextBefore: null };
  return readPage(await settle(() => list(before)), [COURSE_ANNOUNCEMENT_KIND]);
}

/** One page of the student's retention warnings; a transport without that route reads as an empty page. A refusal (a teacher's session) is "unavailable", which the bell never shows as an error. Never throws. */
export async function readRetentionInbox(transport: InboxTransport, before?: string): Promise<InboxRead> {
  const list = transport.listRetention;
  if (list === undefined) return { kind: "available", items: [], nextBefore: null };
  return readPage(await settle(() => list(before)), [RETENTION_WARNING_KIND]);
}

/** One page of the new messages in the person's conversations; a transport without that route reads as an empty page. Never throws. */
export async function readMessageInbox(transport: InboxTransport, before?: string): Promise<InboxRead> {
  const list = transport.listMessages;
  if (list === undefined) return { kind: "available", items: [], nextBefore: null };
  return readPage(await settle(() => list(before)), [CONVERSATION_MESSAGE_KIND]);
}

/** One page of the student's grade lines; a transport without that route reads as an empty page. A teacher's session or an older server is "unavailable", which the bell never shows as an error. Never throws. */
export async function readGradeInbox(transport: InboxTransport, before?: string): Promise<InboxRead> {
  const list = transport.listGrades;
  if (list === undefined) return { kind: "available", items: [], nextBefore: null };
  return readPage(await settle(() => list(before)), GRADE_KINDS);
}

/** One page of the summaries; a transport without that route reads as an empty page. A summary has no target, so its own id stands for it. Never throws. */
export async function readDigestInbox(transport: InboxTransport, before?: string): Promise<InboxRead> {
  const list = transport.listDigest;
  if (list === undefined) return { kind: "available", items: [], nextBefore: null };
  return readPage(await settle(() => list(before)), [DIGEST_KIND], (raw) => ({ ...raw, targetId: raw.id }));
}

/** One page of the mentorship notifications; a transport without that route reads as an empty page. Never throws. */
export async function readMentorshipInbox(transport: InboxTransport, before?: string): Promise<InboxRead> {
  const list = transport.listMentorship;
  if (list === undefined) return { kind: "available", items: [], nextBefore: null };
  return readPage(await settle(() => list(before)), [MENTORSHIP_KIND], (raw) => ({ ...raw, kind: MENTORSHIP_KIND }));
}

async function settle(ask: () => Promise<InboxAnswer>): Promise<InboxAnswer | null> {
  try {
    return await ask();
  } catch {
    return null;
  }
}

function readPage(answer: InboxAnswer | null, kinds: readonly string[], stamp?: (raw: Record<string, unknown>) => Record<string, unknown>): InboxRead {
  try {
    if (answer === null) return { kind: "unavailable" };
    if (!answer.ok) return { kind: answer.status === 401 ? "signedOut" : "unavailable" };
    const body = answer.body as { notifications?: unknown; nextBefore?: unknown } | null;
    if (typeof body !== "object" || body === null || !Array.isArray(body.notifications) || body.notifications.length > MAX_PAGE) {
      return { kind: "unavailable" };
    }
    const next = body.nextBefore;
    if (!(next === null || next === undefined || (typeof next === "string" && UUID.test(next)))) return { kind: "unavailable" };
    const items = body.notifications.map((raw) => inboxItem(stamp !== undefined && typeof raw === "object" && raw !== null && !Array.isArray(raw) ? stamp(raw as Record<string, unknown>) : raw, kinds)).filter((item): item is InboxItem => item !== null);
    return { kind: "available", items, nextBefore: typeof next === "string" ? next.toLowerCase() : null };
  } catch {
    return { kind: "unavailable" };
  }
}

/** The most pages one inbox is followed through when everything unread is collected (50 each: far beyond any real inbox, and a stop for a cursor that never ends). */
export const MAX_PAGES = 100;

/**
 * Every unread id of both inboxes, following nextBefore through all pages. A page that fails or a cursor
 * that repeats ends that inbox; the ids found so far still count, so "mark all" never does less than it can.
 */
export async function readUnreadIds(transport: InboxTransport): Promise<string[]> {
  const ids = new Set<string>();
  const walk = async (page: (before?: string) => Promise<InboxRead>) => {
    const seen = new Set<string>();
    let before: string | undefined;
    for (let i = 0; i < MAX_PAGES; i += 1) {
      const read = await page(before);
      if (read.kind !== "available") return;
      for (const item of read.items) if (item.readAt === null && item.archivedAt === null) ids.add(item.id);
      if (read.nextBefore === null || seen.has(read.nextBefore)) return;
      seen.add(read.nextBefore);
      before = read.nextBefore;
    }
  };
  await Promise.all([
    walk((before) => readInbox(transport, before)), walk((before) => readQuestionnaireInbox(transport, before)), walk((before) => readMentorshipInbox(transport, before)),
    walk((before) => readWorkEventInbox(transport, before)), walk((before) => readAnnouncementInbox(transport, before)),
    walk((before) => readRetentionInbox(transport, before)), walk((before) => readDigestInbox(transport, before)), walk((before) => readMessageInbox(transport, before)),
    walk((before) => readGradeInbox(transport, before)),
  ]);
  return [...ids];
}

/** Marks one notification read; the contract answers 204 without a body. Never throws. */
export async function markInboxRead(transport: InboxTransport, id: string): Promise<InboxMark> {
  if (!UUID.test(id)) return { kind: "notFound" };
  try {
    const answer = await transport.markRead(id.toLowerCase());
    if (answer.ok) return { kind: "marked" };
    if (answer.status === 401) return { kind: "signedOut" };
    return answer.status === 404 ? { kind: "notFound" } : { kind: "unavailable" };
  } catch {
    return { kind: "unavailable" };
  }
}

export type ArchiveResult = { readonly kind: "done" } | { readonly kind: "signedOut" | "notFound" | "invalid" | "unavailable" };

const resultOf = (answer: InboxAnswer): ArchiveResult => {
  if (answer.ok) return { kind: "done" };
  if (answer.status === 401) return { kind: "signedOut" };
  if (answer.status === 404) return { kind: "notFound" };
  return answer.status === 422 ? { kind: "invalid" } : { kind: "unavailable" };
};

/** One archive step (archive, restore, snooze). 204 is "done"; 401, 404, 422 and anything else are told apart, and nothing throws, so the caller can go back to the last confirmed state. */
export async function archiveStep(
  transport: InboxTransport, step: "archive" | "restore" | "snooze", id: string, until?: string,
): Promise<ArchiveResult> {
  if (!UUID.test(id)) return { kind: "notFound" };
  try {
    const ask = step === "snooze" ? (until === undefined ? undefined : transport.snooze?.bind(transport, id.toLowerCase(), until)) : transport[step]?.bind(transport, id.toLowerCase());
    if (ask === undefined) return { kind: "unavailable" };
    return resultOf(await ask());
  } catch {
    return { kind: "unavailable" };
  }
}

/** The kinds the person muted, as the server keeps them; null when the read failed (the last confirmed set then stays). */
export async function readMutedKinds(transport: InboxTransport): Promise<string[] | null> {
  return mutedOf(await settle(async () => (transport.mutedKinds === undefined ? { ok: false, status: 503 } : transport.mutedKinds())));
}

/** Replaces the muted kinds; the server answers with the set it kept (null: not done, keep the last confirmed set). */
export async function writeMutedKinds(transport: InboxTransport, kinds: readonly string[]): Promise<string[] | null> {
  return mutedOf(await settle(async () => (transport.setMutedKinds === undefined ? { ok: false, status: 503 } : transport.setMutedKinds(kinds))));
}

function mutedOf(answer: InboxAnswer | null): string[] | null {
  if (answer === null || !answer.ok) return null;
  const body = answer.body as { kinds?: unknown } | null;
  if (typeof body !== "object" || body === null || !Array.isArray(body.kinds)) return null;
  return body.kinds.every(k => typeof k === "string") ? body.kinds : null;
}

type MutedKinds = Input<"notifications.muted-kinds-all.put">["body"]["kinds"];

/** The transport createApi takes (named through ApiOptions: no network primitive is named here). */
type Fetch = NonNullable<ApiOptions["fetchImpl"]>;

/**
 * The inbox over the generated client. The client refuses a page whose every
 * item is not the contract's (a kind added on the server first): the raw JSON of
 * such a 200 is kept, so readInbox can skip what it does not know.
 */
export function contractInbox(fetchImpl: Fetch = browserTransport): InboxTransport {
  return {
    list: (before) => readOp("notifications.list.get", before),
    listQuestionnaires: (before) => readOp("notifications.questionnaires.list.get", before),
    listMentorship: (before) => readOp("notifications.mentorship-opened.list.get", before),
    listWorkEvents: (before) => readOp("notifications.work-events.list.get", before),
    listAnnouncements: (before) => readOp("notifications.course-announcements.list.get", before),
    listRetention: (before) => readOp("notifications.retention-warnings.list.get", before),
    listDigest: (before) => readOp("notifications.digest.list.get", before),
    listMessages: (before) => readOp("notifications.conversation-messages.list.get", before),
    listGrades: (before) => readOp("notifications.grades.list.get", before),
    archive: (id) => step("notifications.archive.post", id),
    restore: (id) => step("notifications.restore.post", id),
    snooze: async (id, until) => {
      const result = await createApi({ fetchImpl })("notifications.snooze.post", { params: { id }, query: undefined, body: { until } });
      return result.ok ? { ok: true, body: undefined } : { ok: false, status: result.status };
    },
    mutedKinds: async () => {
      const result = await createApi({ fetchImpl })("notifications.muted-kinds-all.get", { params: undefined, query: undefined, body: undefined });
      return result.ok ? { ok: true, body: result.body } : { ok: false, status: result.status };
    },
    setMutedKinds: async (kinds) => {
      const result = await createApi({ fetchImpl })("notifications.muted-kinds-all.put", { params: undefined, query: undefined, body: { kinds: kinds as MutedKinds } });
      return result.ok ? { ok: true, body: result.body } : { ok: false, status: result.status };
    },
    async markRead(id) {
      // The entry is a plain link: the page leaves at once, so the mark is sent with keepalive and outlives it.
      const lasting: Fetch = (input, init) => fetchImpl(input, { ...init, keepalive: true });
      const result = await createApi({ fetchImpl: lasting })("notifications.read.post", { params: { id }, query: undefined, body: undefined });
      return result.ok ? { ok: true, body: undefined } : { ok: false, status: result.status };
    },
  };

  async function step(op: "notifications.archive.post" | "notifications.restore.post", id: string): Promise<InboxAnswer> {
    const result = await createApi({ fetchImpl })(op, { params: { id }, query: undefined, body: undefined });
    return result.ok ? { ok: true, body: undefined } : { ok: false, status: result.status };
  }

  async function readOp(op: "notifications.list.get" | "notifications.questionnaires.list.get" | "notifications.mentorship-opened.list.get" | "notifications.work-events.list.get" | "notifications.course-announcements.list.get" | "notifications.retention-warnings.list.get" | "notifications.digest.list.get" | "notifications.conversation-messages.list.get" | "notifications.grades.list.get", before: string | undefined): Promise<InboxAnswer> {
    let raw: unknown;
    const keep: Fetch = async (input, init) => {
      const response = await fetchImpl(input, init);
      if (response.status === 200 && response.headers.get("content-type")?.startsWith("application/json")) {
        raw = await response.clone().json().catch(() => undefined);
      }
      return response;
    };
    const result = await createApi({ fetchImpl: keep })(op, {
      params: undefined, query: before === undefined ? {} : { before }, body: undefined,
    });
    if (result.ok) return { ok: true, body: result.body };
    if (result.status === 200 && raw !== undefined) return { ok: true, body: raw };
    return { ok: false, status: result.status };
  }
}

/** Where an entry leads (PD-9): the notice, the work, its receipt, the courses, the questionnaires, or the conversation. A handover reaches the teachers too. */
export function inboxRoute(item: Pick<InboxItem, "kind" | "targetId"> & { readonly courseId?: string | null; readonly conversationId?: string }, staff = false, phone = false): string {
  const id = encodeURIComponent(item.targetId);
  switch (item.kind) {
    // A summary leads to no single thing; the bell links its groups (digestLinks) and uses the profile when it has none.
    case "notification_digest":
      return "/profil#postavke-obavijesti";
    case "assignment_version":
    case "deadline_reminder":
      return `/student/zadatak/${id}`;
    // IDE-T2: on a phone a comment leads to the short answer; the editor is one link away from there.
    case "comment_posted":
      return phone ? `/student/radni-prostor/${id}/komentari` : `/student/radni-prostor/${id}`;
    case "submission_recorded":
      return `/student/radni-prostor/${id}/predaja/potvrda`;
    case "grade_published":
    case "grade_changed":
      return `/student/radni-prostor/${id}`;
    case "course_handover":
      return staff ? "/nastavnik/moji-kolegiji" : "/student/moji-kolegiji";
    case "course_announcement":
      return item.courseId === undefined || item.courseId === null ? "/student/moji-kolegiji" : `/student/moji-kolegiji/${encodeURIComponent(item.courseId)}#objava-${id}`;
    case "questionnaire_opened":
      return `/student/upitnici#upitnik-${id}`;
    case "retention_warning":
      return "/student/moji-zadaci/arhiva";
    case "mentorship_opened":
      return "/student/zahtjev-za-mentorstvo";
    // The teacher's lines: targetId is the assignment (submission_received, revision_sent) or the request (mentorship_requested).
    // The page names no work id, so revision_sent leads to the assignment's submissions, where the work is opened.
    case "submission_received":
    case "revision_sent":
      return `/nastavnik/zadatak/${id}/predaje`;
    case "mentorship_requested":
      return "/nastavnik/radovi-uz-mentora";
    // PORUKE-WEB: a new message opens its conversation (the item's conversationId; targetId names the same conversation).
    case "conversation_message":
      return `/poruke/${encodeURIComponent(item.conversationId ?? item.targetId)}`;
  }
}
