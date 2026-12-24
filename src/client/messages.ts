// PORUKE-WEB (poruke-u-obavijestima): conversations between the users of one institution, over the
// contract of PORUKE-SRV only (messages.conversations.get/post, messages.conversation-messages.get/post,
// messages.read.post). Who may read and write comes from the server (C-23): a conversation the caller is
// not a member of, an unknown id and an account of another institution are the same 404. A refusal is never
// an empty list: "signed out", "not found", "too many" and "unavailable" are states of their own.
import { answerWithKey, releaseShown } from "../../packages/app/src/host/shared/actions/request-key";
import type { ApiOperationId, ApiResult, createApi, Input } from "./api";

type Api = ReturnType<typeof createApi>;
type Ok<Id extends ApiOperationId> = Extract<ApiResult<Id>, { ok: true }>;

export type ConversationPage = Ok<"messages.conversations.get">["body"];
export type Conversation = ConversationPage["conversations"][number];
export type MessagePage = Ok<"messages.conversation-messages.get">["body"];
export type Message = MessagePage["messages"][number];
export type NewConversation = Input<"messages.conversations.post">["body"];

/** The bounds of the contract: 1 to 4000 characters of text, a title of 1 to 120, at most 100 members with the caller. */
export const MAX_TEXT = 4000;
export const MAX_TITLE = 120;
export const MAX_OTHERS = 99;

export type PageRead<T> =
  | { readonly kind: "ok"; readonly page: T }
  | { readonly kind: "signedOut" }
  /** 404: not a member, an unknown id, or a cursor that is not the caller's. */
  | { readonly kind: "notFound" }
  | { readonly kind: "unavailable" };

export type SendOutcome<T> =
  | { readonly kind: "sent"; readonly value: T }
  /** `unconfirmed` here and on the refusals below: this request wrote nothing, but an earlier attempt with the same content may have. */
  | { readonly kind: "signedOut"; readonly unconfirmed?: true }
  /** 404: the conversation is not the caller's, or a recipient is unknown, of another institution or does not take messages from the caller. This request wrote nothing. */
  | { readonly kind: "notFound"; readonly unconfirmed?: true }
  /** 400, 413, 415, 422: the text, the title or the members are outside the contract. This request wrote nothing. */
  | { readonly kind: "invalid"; readonly unconfirmed?: true }
  /** 429: more than the server allows in a minute or a day. Nothing was written. */
  | { readonly kind: "tooMany" }
  /** 403: the server's guard refused the request (origin, cross-site) before anything was written. */
  | { readonly kind: "refused"; readonly unconfirmed?: true }
  /** 503, a timeout, a broken connection: the message may or may not have been written. */
  | { readonly kind: "unknown" };

export type ReadMark = { readonly kind: "marked" } | { readonly kind: "signedOut" | "notFound" | "unavailable" };

const SIGNED_OUT: ReadonlySet<string> = new Set(["unauthorized", "session_expired"]);
const isSignedOut = (r: { readonly status: number; readonly code: string }) => r.status === 401 || SIGNED_OUT.has(r.code);
const isNotFound = (r: { readonly status: number; readonly code: string }) => r.status === 404 || r.code === "not_found";
const INVALID: ReadonlySet<number> = new Set([400, 413, 415, 422]);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isId = (value: string): boolean => UUID.test(value);

/** The client rejects when the connection drops or the body cannot be read. */
async function attempt<T>(run: () => Promise<T>): Promise<T | null> {
  try {
    return await run();
  } catch {
    return null;
  }
}

function pageOf<T>(r: { readonly ok: true; readonly body: T } | { readonly ok: false; readonly status: number; readonly code: string } | null): PageRead<T> {
  if (r === null) return { kind: "unavailable" };
  if (r.ok) return { kind: "ok", page: r.body };
  if (isSignedOut(r)) return { kind: "signedOut" };
  return isNotFound(r) ? { kind: "notFound" } : { kind: "unavailable" };
}

function sentOf<T>(r: { readonly ok: true; readonly body: T } | { readonly ok: false; readonly status: number; readonly code: string; readonly unconfirmed?: true } | null): SendOutcome<T> {
  if (r === null) return { kind: "unknown" };
  if (r.ok) return { kind: "sent", value: r.body };
  const earlier = r.unconfirmed ? { unconfirmed: true as const } : {};
  if (isSignedOut(r)) return { kind: "signedOut", ...earlier };
  if (isNotFound(r)) return { kind: "notFound", ...earlier };
  if (r.status === 429) return { kind: "tooMany" };
  if (r.status === 403) return { kind: "refused", ...earlier };
  // A request the client refused before sending it (status 0) broke the contract: nothing left the browser.
  if (INVALID.has(r.status) || r.status === 0) return { kind: "invalid", ...earlier };
  return { kind: "unknown" };
}

/** One page (50) of the caller's own conversations, latest activity first. */
export async function readConversations(call: Api, before?: string): Promise<PageRead<ConversationPage>> {
  if (before !== undefined && !isId(before)) return { kind: "notFound" };
  return pageOf(await attempt(() => call("messages.conversations.get", { params: undefined, query: before === undefined ? {} : { before }, body: undefined })));
}

/** One page (50) of the messages of a conversation, newest first. An answer for another conversation is no answer. */
export async function readMessages(call: Api, conversationId: string, before?: string): Promise<PageRead<MessagePage>> {
  if (!isId(conversationId) || (before !== undefined && !isId(before))) return { kind: "notFound" };
  const id = conversationId.toLowerCase();
  const read: PageRead<MessagePage> = pageOf(await attempt(() => call("messages.conversation-messages.get", {
    params: { conversationId: id }, query: before === undefined ? {} : { before }, body: undefined,
  })));
  return read.kind === "ok" && read.page.conversationId.toLowerCase() !== id ? { kind: "unavailable" } : read;
}

const messageWrite = (conversationId: string) => `messages.conversation-messages.post:${conversationId.toLowerCase()}`;
const NONE: ReadonlySet<string> = new Set();

/** After a refresh of a conversation: the caller's own messages in it, so that a message whose answer was lost and which is now on screen counts as sent. Gives back the texts settled this way. */
export function noteShown(conversationId: string, messages: readonly Pick<Message, "messageId" | "senderId" | "body">[], selfId: string): string[] {
  return releaseShown(messageWrite(conversationId), messages.filter((m) => m.senderId === selfId).map((m) => ({ id: m.messageId, content: { body: m.body } }))).map((settled) => settled.body);
}

/**
 * Writes one message to a conversation of the caller. Sent again after a lost answer it repeats the same `requestKey`,
 * so it is never written twice. `shown`: the messages on screen when the person pressed send; the same text sent on
 * purpose once more is a message of its own.
 */
export async function sendMessage(call: Api, conversationId: string, text: string, shown: ReadonlySet<string> = NONE): Promise<SendOutcome<Message>> {
  if (!isId(conversationId)) return { kind: "notFound" };
  if (textProblem(text) !== null) return { kind: "invalid" };
  const id = conversationId.toLowerCase();
  const sent = sentOf(await attempt(() => answerWithKey(messageWrite(id), { body: text }, (requestKey) =>
    call("messages.conversation-messages.post", { params: { conversationId: id }, query: undefined, body: { body: text, requestKey } }),
  { shown: { ids: shown, idOf: (answer) => answer.body.message.messageId } })));
  return sent.kind === "sent" ? { kind: "sent", value: sent.value.message } : sent;
}

/** Starts a conversation with its first message; one other member without a title goes to the pair's existing conversation. The key is repeated as in `sendMessage`; `shown` are the last messages of the conversations on screen. */
export async function startConversation(call: Api, start: NewConversation, shown: ReadonlySet<string> = NONE): Promise<SendOutcome<Ok<"messages.conversations.post">["body"]>> {
  const others = [...new Set(start.participantIds.map((id) => id.toLowerCase()))];
  if (others.length === 0 || others.length > MAX_OTHERS || !others.every(isId)) return { kind: "invalid" };
  if (textProblem(start.body) !== null || (typeof start.title === "string" && titleProblem(start.title) !== null)) return { kind: "invalid" };
  const body: NewConversation = { participantIds: others, body: start.body, ...(typeof start.title === "string" ? { title: start.title } : {}) };
  return sentOf(await attempt(() => answerWithKey("messages.conversations.post", body, (requestKey) =>
    call("messages.conversations.post", { params: undefined, query: undefined, body: { ...body, requestKey } }),
  { shown: { ids: shown, idOf: (answer) => answer.body.message.messageId } })));
}

/** The caller has read the conversation up to its newest message; their notifications of it are marked read too. */
export async function markConversationRead(call: Api, conversationId: string): Promise<ReadMark> {
  if (!isId(conversationId)) return { kind: "notFound" };
  const r = await attempt(() => call("messages.read.post", { params: { conversationId: conversationId.toLowerCase() }, query: undefined, body: undefined }));
  if (r === null) return { kind: "unavailable" };
  if (r.ok) return { kind: "marked" };
  if (isSignedOut(r)) return { kind: "signedOut" };
  return isNotFound(r) ? { kind: "notFound" } : { kind: "unavailable" };
}

// Characters the server refuses in a text or a title: control characters (a line break and a tab excepted in a text)
// and invisible ones (zero width, joiners, direction marks and overrides, the byte order mark, soft hyphen).
// Half of a split character (a lone surrogate) cannot be sent as UTF-8 at all.
const CONTROL = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/u;
const CONTROL_IN_TITLE = /[\u0000-\u001f\u007f-\u009f]/u;
const INVISIBLE = /[\u00ad\u061c\u180e\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\p{Cs}]/u;

export type TextProblem = "empty" | "tooLong" | "badCharacter";

/** Why a text would be refused, or null: blank, over 4000 characters, or with a control or invisible character. */
export function textProblem(text: string): TextProblem | null {
  if (text.trim() === "") return "empty";
  if ([...text].length > MAX_TEXT) return "tooLong";
  return CONTROL.test(text) || INVISIBLE.test(text) ? "badCharacter" : null;
}

/** Why a group's title would be refused, or null. */
export function titleProblem(title: string): TextProblem | null {
  if (title.trim() === "") return "empty";
  if ([...title].length > MAX_TITLE) return "tooLong";
  return CONTROL_IN_TITLE.test(title) || INVISIBLE.test(title) ? "badCharacter" : null;
}

/** A line ending of another system becomes "\n" (a bare "\r" is a control character the server refuses). */
export const normalizeText = (text: string): string => text.replace(/\r\n?/g, "\n");
