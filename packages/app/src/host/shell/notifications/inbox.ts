// P-1 (NF-1, WEB-NUZ-NF1): the bell over the contract's inbox, notifications.list.get
// and notifications.read.post of the generated extract, reached only through
// createApi (no-direct-api). The contract's page is { notifications[], nextBefore }
// with five kinds; a kind the app does not know (or an item of another shape) is
// skipped, so one new kind never empties the bell (PD-9: "nepoznata vrsta se
// preskače"). The count is derived from the kept items, never trusted on its own.

import { browserTransport, createApi, type ApiOptions } from "../../../../../../src/client/api";

export const INBOX_KINDS = ["assignment_version", "deadline_reminder", "comment_posted", "submission_recorded", "course_handover"] as const;
export type InboxKind = (typeof INBOX_KINDS)[number];
/** The kind of notifications.questionnaires.list.get (SRV #1167): its own route and page, so notifications.list.get leaves it out. */
export const QUESTIONNAIRE_KIND = "questionnaire_opened" as const;
export type AnyInboxKind = InboxKind | typeof QUESTIONNAIRE_KIND;

export type InboxItem = {
  readonly id: string;
  readonly kind: AnyInboxKind;
  /** The assignment the notification is about (for course_handover: the course; the bell then opens "Moji kolegiji"; for questionnaire_opened: the questionnaire). */
  readonly targetId: string;
  readonly createdAt: string;
  readonly readAt: string | null;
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
  markRead: (id: string) => Promise<InboxAnswer>;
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
  return { id: r.id.toLowerCase(), kind: r.kind as AnyInboxKind, targetId: r.targetId.toLowerCase(), createdAt: r.createdAt, readAt: r.readAt };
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

async function settle(ask: () => Promise<InboxAnswer>): Promise<InboxAnswer | null> {
  try {
    return await ask();
  } catch {
    return null;
  }
}

function readPage(answer: InboxAnswer | null, kinds: readonly string[]): InboxRead {
  try {
    if (answer === null) return { kind: "unavailable" };
    if (!answer.ok) return { kind: answer.status === 401 ? "signedOut" : "unavailable" };
    const body = answer.body as { notifications?: unknown; nextBefore?: unknown } | null;
    if (typeof body !== "object" || body === null || !Array.isArray(body.notifications) || body.notifications.length > MAX_PAGE) {
      return { kind: "unavailable" };
    }
    const next = body.nextBefore;
    if (!(next === null || next === undefined || (typeof next === "string" && UUID.test(next)))) return { kind: "unavailable" };
    const items = body.notifications.map((raw) => inboxItem(raw, kinds)).filter((item): item is InboxItem => item !== null);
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
      for (const item of read.items) if (item.readAt === null) ids.add(item.id);
      if (read.nextBefore === null || seen.has(read.nextBefore)) return;
      seen.add(read.nextBefore);
      before = read.nextBefore;
    }
  };
  await Promise.all([walk((before) => readInbox(transport, before)), walk((before) => readQuestionnaireInbox(transport, before))]);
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
    async markRead(id) {
      // The entry is a plain link: the page leaves at once, so the mark is sent with keepalive and outlives it.
      const lasting: Fetch = (input, init) => fetchImpl(input, { ...init, keepalive: true });
      const result = await createApi({ fetchImpl: lasting })("notifications.read.post", { params: { id }, query: undefined, body: undefined });
      return result.ok ? { ok: true, body: undefined } : { ok: false, status: result.status };
    },
  };

  async function readOp(op: "notifications.list.get" | "notifications.questionnaires.list.get", before: string | undefined): Promise<InboxAnswer> {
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

/** Where an entry leads (PD-9): the notice, the work, its receipt, the courses, or the questionnaires. */
export function inboxRoute(item: Pick<InboxItem, "kind" | "targetId">): string {
  const id = encodeURIComponent(item.targetId);
  switch (item.kind) {
    case "assignment_version":
    case "deadline_reminder":
      return `/zadatak/${id}`;
    case "comment_posted":
      return `/rad/${id}`;
    case "submission_recorded":
      return `/rad/${id}/predaja/potvrda`;
    case "course_handover":
      return "/zadaci/kolegiji";
    case "questionnaire_opened":
      return "/zadaci/upitnici";
  }
}
