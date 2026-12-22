// STE-NOV-1: what the student's Poruke shows, from the conversations and the teachers of the student's courses
// (student.assignments.get). The conversation routes give member ids only, so a name comes from the courses; a member
// the student has no course with is "Sudionik". Pure functions.
import type { MyCourse } from "../read/assignments";
import type { Conversation, Message } from "./contract";
import { conversationsHr as t } from "./messages.hr";

/** A teacher the student may write to: a holder or collaborator of one of the student's courses. */
export type Contact = { readonly id: string; readonly name: string; readonly courses: readonly string[] };

/** The longest message the routes take. */
export const MAX_BODY = 4000;

const collator = new Intl.Collator("hr");

export function contactsOf(courses: readonly MyCourse[]): Contact[] {
  const byId = new Map<string, { id: string; name: string; family: string; courses: string[] }>();
  for (const course of courses) {
    for (const teacher of course.teachers ?? []) {
      const id = teacher.id.toLowerCase();
      const known = byId.get(id);
      if (known) { if (!known.courses.includes(course.name)) known.courses.push(course.name); continue; }
      byId.set(id, { id, name: `${teacher.givenName} ${teacher.familyName}`.trim(), family: teacher.familyName, courses: [course.name] });
    }
  }
  return [...byId.values()]
    .sort((a, b) => collator.compare(a.family, b.family) || collator.compare(a.name, b.name))
    .map(({ id, name, courses }) => ({ id, name, courses }));
}

const byIdOf = (contacts: readonly Contact[]) => new Map(contacts.map((c) => [c.id, c] as const));

/**
 * The student's own id, which no read gives: in a conversation of two, the member who is not one of the student's
 * teachers. Null when that cannot be told (a group, or both or neither known); a sent message then names it.
 */
export function selfIdOf(conversation: Pick<Conversation, "kind" | "memberIds">, contacts: readonly Contact[]): string | null {
  if (conversation.kind !== "direct" || conversation.memberIds.length !== 2) return null;
  const known = byIdOf(contacts);
  const others = conversation.memberIds.filter((id) => !known.has(id.toLowerCase()));
  return others.length === 1 ? others[0]! : null;
}

/** The title of a conversation, or the names of the others in it. */
export function conversationLabel(conversation: Pick<Conversation, "title" | "memberIds">, contacts: readonly Contact[], selfId: string | null): string {
  if (conversation.title) return conversation.title;
  const known = byIdOf(contacts);
  const names = conversation.memberIds.filter((id) => id !== selfId).map((id) => known.get(id.toLowerCase())?.name ?? null);
  const named = names.filter((n): n is string => n !== null);
  const unknown = names.length - named.length;
  return [...named, ...(unknown > 0 ? [unknown === 1 ? t.someone : t.others(unknown)] : [])].join(", ");
}

/** Who wrote a message: "Vi", a teacher's name or "Sudionik". */
export function senderLabel(message: Pick<Message, "senderId">, contacts: readonly Contact[], selfId: string | null): string {
  if (selfId !== null && message.senderId === selfId) return t.you;
  return byIdOf(contacts).get(message.senderId.toLowerCase())?.name ?? t.someone;
}

/** Newest activity first: the last message, else when the conversation began. */
export function byActivity(conversations: readonly Conversation[]): Conversation[] {
  const at = (c: Conversation) => c.lastMessage?.createdAt ?? c.createdAt;
  return [...conversations].sort((a, b) => at(b).localeCompare(at(a)));
}

export const unreadTotal = (conversations: readonly Pick<Conversation, "unreadCount">[]): number =>
  conversations.reduce((sum, c) => sum + c.unreadCount, 0);

/** The conversation of two with this teacher, if there is one, so a new message goes there and not into a second one. */
export function directWith(conversations: readonly Conversation[], teacherId: string): Conversation | null {
  const id = teacherId.toLowerCase();
  return conversations.find((c) => c.kind === "direct" && c.memberIds.length === 2 && c.memberIds.some((m) => m.toLowerCase() === id)) ?? null;
}

export type DraftProblem = "empty" | "tooLong" | "unreadable";

/** What stops a message before it is sent; null when it can go. The server checks the same again. */
export function draftProblem(body: string): DraftProblem | null {
  if (body.trim() === "") return "empty";
  if ([...body].length > MAX_BODY || body.length > MAX_BODY) return "tooLong";
  // The routes refuse a NUL and a lone half of a surrogate pair.
  if (body.includes("\u0000") || /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(body)) return "unreadable";
  return null;
}

/** The thread with a message just sent, newest first, once. */
export function withMessage(messages: readonly Message[], message: Message): Message[] {
  return [message, ...messages.filter((m) => m.messageId !== message.messageId)];
}
