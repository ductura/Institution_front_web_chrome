// PORUKE-WEB: the pure part of the conversations page. The contract returns identifiers only (memberIds,
// senderId) and the session read (profile.me.get) names no account id, so names come from what the person's role may already read
// (the teacher's course students, the student's mentor candidates) and the caller's own id is learnt, never guessed.
import type { Conversation, Message, MessagePage } from "@/client/messages";

import { porukeMessages as t } from "./messages.hr";

export type Person = {
  readonly id: string;
  readonly name: string;
  /** What the page knows of the person ("Student · Kolegij · Grupa"), or null. */
  readonly detail: string | null;
};
export type Directory = ReadonlyMap<string, Person>;

/** A group of a teacher's course: its students are chosen together and the group's name is the conversation's title. */
export type CourseGroup = {
  readonly key: string;
  readonly label: string;
  readonly memberIds: readonly string[];
};

export const EMPTY_DIRECTORY: Directory = new Map();

/**
 * The caller's own account id. Known from an answer of the server (the sender of a message they wrote, the
 * creator of a conversation they started); else the one id every conversation of theirs has (the caller is a
 * member of each, so with two or more conversations that id is theirs); else null, and nothing is shown as "Vi".
 */
export function selfIdOf(conversations: readonly Pick<Conversation, "memberIds">[], known: string | null): string | null {
  if (known !== null) return known;
  if (conversations.length < 2) return null;
  const [first, ...rest] = conversations.map((c) => new Set(c.memberIds.map((id) => id.toLowerCase())));
  if (first === undefined) return null;
  const shared = [...first].filter((id) => rest.every((members) => members.has(id)));
  return shared.length === 1 ? shared[0] ?? null : null;
}

/** A member's name: "Vi" for the caller, the known name, else "Sudionik" with the last four characters of the id. */
export function nameOf(id: string, directory: Directory, selfId: string | null): string {
  const key = id.toLowerCase();
  if (selfId !== null && key === selfId) return t.you;
  return directory.get(key)?.name ?? t.someone(key.slice(-4));
}

/** A conversation's name: its title, else the other members (three named, then "i još N"). */
export function conversationName(conversation: Pick<Conversation, "title" | "memberIds">, directory: Directory, selfId: string | null): string {
  if (conversation.title !== null && conversation.title.trim() !== "") return conversation.title;
  const others = conversation.memberIds.map((id) => id.toLowerCase()).filter((id) => id !== selfId);
  const names = others.slice(0, 3).map((id) => nameOf(id, directory, selfId));
  return names.length === 0 ? t.you : t.others(names, others.length - names.length);
}

/** Pages of conversations together: one line per conversation (the newer answer wins), latest activity first. */
export function mergeConversations(known: readonly Conversation[], page: readonly Conversation[]): Conversation[] {
  const byId = new Map(known.map((c) => [c.conversationId.toLowerCase(), c] as const));
  for (const c of page) byId.set(c.conversationId.toLowerCase(), c);
  return [...byId.values()].sort((a, b) => activityOf(b).localeCompare(activityOf(a)) || b.conversationId.localeCompare(a.conversationId));
}

const activityOf = (c: Pick<Conversation, "lastMessage" | "createdAt">) => c.lastMessage?.createdAt ?? c.createdAt;

/** The messages of every page read, oldest first (the server sends newest first), each once. */
export function chronological(known: readonly Message[], page: readonly Message[]): Message[] {
  const byId = new Map(known.map((m) => [m.messageId.toLowerCase(), m] as const));
  for (const m of page) byId.set(m.messageId.toLowerCase(), m);
  return [...byId.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.messageId.localeCompare(b.messageId));
}

/** Where the known run of a newest-first list starts: the newest item the server has answered with, and its time. */
export type Head = { readonly id: string; readonly at: string };
export const messageHead = (m: Message): Head => ({ id: m.messageId.toLowerCase(), at: m.createdAt });
export const conversationHead = (c: Conversation): Head => ({ id: c.conversationId.toLowerCase(), at: activityOf(c) });

type NewestFirst<T> = { readonly items: readonly T[]; readonly nextBefore: string | null };
/** joined: the items reach what was known, so the two are one run without a gap; else they stand alone, with their own cursor. */
export type Run<T> = NewestFirst<T> & { readonly joined: boolean };

/** The most pages one refresh reads to reach what is known; a longer absence starts again from the newest page. */
export const MAX_JOIN_PAGES = 10;

/**
 * Reads on from the newest page until it reaches the known head, so more than one page of news leaves no gap that
 * "older" could not fill. A shared id alone proves nothing: a message the person has just sent, or a conversation that
 * moved to the top, may stand above items never read. So the head must be there unmoved, or the run must go past its time.
 */
export async function readToHead<T>(first: NewestFirst<T>, known: Head | null, headOf: (item: T) => Head, next: (before: string) => Promise<NewestFirst<T> | null>): Promise<Run<T>> {
  let { items, nextBefore } = first;
  if (known === null) return { items, nextBefore, joined: false };
  const reached = () => {
    const last = items[items.length - 1];
    return last !== undefined && (headOf(last).at < known.at || items.some((item) => headOf(item).id === known.id && headOf(item).at === known.at));
  };
  for (let pages = 1; !reached(); pages++) {
    if (nextBefore === null || pages >= MAX_JOIN_PAGES) return { items, nextBefore, joined: false };
    const page = await next(nextBefore);
    if (page === null) return { items, nextBefore, joined: false };
    items = [...items, ...page.items];
    nextBefore = page.nextBefore;
  }
  return { items, nextBefore, joined: true };
}

type AwayNotice = NonNullable<MessagePage["awayNotices"]>[number];

/** The members away now, one line each (the latest end): the contract gives a notice per message and member. The caller has none. */
export function awayNow(notices: readonly AwayNotice[], now: number, selfId: string | null): AwayNotice[] {
  const byUser = new Map<string, AwayNotice>();
  for (const notice of notices) {
    const id = notice.userId.toLowerCase();
    const known = byUser.get(id);
    if (id === selfId || Date.parse(notice.endsAt) <= now || (known !== undefined && known.endsAt >= notice.endsAt)) continue;
    byUser.set(id, notice);
  }
  return [...byUser.values()];
}

/** The teacher's course groups: one per named group of a course, and the whole course. A course without students has none. */
export function courseGroupsOf(courses: readonly { readonly id: string; readonly name: string; readonly students: readonly { readonly studentId: string; readonly groupName: string | null }[] }[]): CourseGroup[] {
  const out: CourseGroup[] = [];
  for (const course of courses) {
    const all = [...new Set(course.students.map((s) => s.studentId.toLowerCase()))];
    if (all.length === 0) continue;
    const names = [...new Set(course.students.map((s) => s.groupName).filter((g): g is string => g !== null && g.trim() !== ""))].sort((a, b) => a.localeCompare(b, "hr"));
    for (const name of names) {
      const ids = [...new Set(course.students.filter((s) => s.groupName === name).map((s) => s.studentId.toLowerCase()))];
      out.push({ key: `${course.id}:${name}`, label: t.start.groupOf(course.name, name), memberIds: ids });
    }
    out.push({ key: `${course.id}:*`, label: t.start.groupOf(course.name, t.start.wholeCourse), memberIds: all });
  }
  return out;
}

/** People the person may pick: the directory, and every member of their conversations (unnamed ones as "Sudionik"), never the caller. */
export function pickablePeople(directory: Directory, conversations: readonly Pick<Conversation, "memberIds">[], selfId: string | null): Person[] {
  const byId = new Map(directory);
  for (const c of conversations) for (const raw of c.memberIds) {
    const id = raw.toLowerCase();
    if (!byId.has(id)) byId.set(id, { id, name: t.someone(id.slice(-4)), detail: null });
  }
  if (selfId !== null) byId.delete(selfId);
  return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name, "hr") || a.id.localeCompare(b.id));
}

/** Search without regard to case or diacritics ("sime" finds "Šime"). */
export function matches(person: Person, query: string): boolean {
  const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLocaleLowerCase("hr");
  const q = fold(query.trim());
  return q === "" || fold(`${person.name} ${person.detail ?? ""}`).includes(q);
}

const DAY = new Intl.DateTimeFormat("hr", { timeZone: "Europe/Zagreb", day: "numeric", month: "numeric", year: "numeric" });
const TIME = new Intl.DateTimeFormat("hr", { timeZone: "Europe/Zagreb", hour: "2-digit", minute: "2-digit" });

/** "19. 12. 2026. u 14:05" in Zagreb time; an instant that cannot be read is "". */
export function stampOf(iso: string): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return "";
  return `${DAY.format(at)} u ${TIME.format(at)}`;
}
