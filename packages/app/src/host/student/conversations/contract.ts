// STE-NOV-1: the student's side of Poruke, over the conversation routes (PAR-POR-SRV): the list of conversations, one
// conversation's messages, a new message, a new conversation with a teacher and the mark that it was read. Every read
// goes through the generated client and its answer is checked against the contract; a failure is a state of its own,
// never an empty list.
import migrationContracts from "../../../../../../src/client/migration-contracts.generated.json" with { type: "json" };
import type { ApiResult, createApi } from "../../../../../../src/client/api";
import { matchesSchema, type Schema } from "../../../../../../src/client/schema-check";
import { answerWithKey, releaseShown } from "../../shared/actions/request-key";

export type ConversationsCall = ReturnType<typeof createApi>;

export type Message = { readonly messageId: string; readonly conversationId: string; readonly senderId: string; readonly body: string; readonly createdAt: string };
export type Conversation = {
  readonly conversationId: string;
  readonly kind: "direct" | "group";
  readonly title: string | null;
  readonly createdBy: string;
  readonly createdAt: string;
  readonly memberIds: readonly string[];
  readonly lastMessage: Message | null;
  readonly unreadCount: number;
};

/** `unconfirmed`: this request wrote nothing, but an earlier attempt with the same content may have. */
type Failure = { readonly kind: "signedOut" | "notFound"; readonly unconfirmed?: true } | { readonly kind: "unavailable" };
export type ListRead = { readonly kind: "ready"; readonly conversations: readonly Conversation[]; readonly more: boolean } | Failure;
export type ThreadRead = { readonly kind: "ready"; readonly messages: readonly Message[]; readonly nextBefore: string | null } | Failure;
export type Sent<T> = { readonly kind: "sent"; readonly value: T } | { readonly kind: "refused"; readonly reason: "invalid" | "tooMany"; readonly unconfirmed?: true } | Failure;

const C = migrationContracts as unknown as Record<string, { responses: Record<string, { content: { "application/json": { schema: Schema } } }> }>;
const schema = (id: string, status: string) => C[id]!.responses[status]!.content["application/json"].schema;
const LIST = schema("messages.conversations.get", "200");
const THREAD = schema("messages.conversation-messages.get", "200");
const SENT = schema("messages.conversation-messages.post", "201");
const STARTED = schema("messages.conversations.post", "201");

/** Pages of conversations read at once (50 each); a longer list says there is more, never that it ended. */
const MAX_PAGES = 4;

type Refused = { ok: false; status: number; unconfirmed?: true };
const earlier = (r: Refused) => (r.unconfirmed ? { unconfirmed: true as const } : {});

function failure(r: Refused): Failure {
  if (r.status === 401) return { kind: "signedOut", ...earlier(r) };
  if (r.status === 404) return { kind: "notFound", ...earlier(r) };
  return { kind: "unavailable" };
}

function refusal(r: Refused): Sent<never> {
  if (r.status === 422) return { kind: "refused", reason: "invalid", ...earlier(r) };
  if (r.status === 429) return { kind: "refused", reason: "tooMany" };
  return failure(r);
}

/** The conversations, newest page first, up to MAX_PAGES pages. */
export async function readConversations(call: ConversationsCall): Promise<ListRead> {
  const all: Conversation[] = [];
  let before: string | null = null;
  try {
    for (let page = 0; page < MAX_PAGES; page++) {
      const r: ApiResult<"messages.conversations.get"> = await call("messages.conversations.get", { params: undefined, query: before === null ? {} : { before }, body: undefined });
      if (!r.ok) return failure(r);
      if (!matchesSchema(LIST, r.body)) return { kind: "unavailable" };
      all.push(...(r.body.conversations as Conversation[]));
      before = r.body.nextBefore;
      if (before === null) break;
    }
  } catch {
    return { kind: "unavailable" };
  }
  if (new Set(all.map((c) => c.conversationId)).size !== all.length) return { kind: "unavailable" };
  return { kind: "ready", conversations: all, more: before !== null };
}

/** One page of a conversation's messages, newest first; `before` reads the older page. */
export async function readThread(call: ConversationsCall, conversationId: string, before: string | null = null): Promise<ThreadRead> {
  try {
    const r = await call("messages.conversation-messages.get", { params: { conversationId }, query: before === null ? {} : { before }, body: undefined });
    if (!r.ok) return failure(r);
    if (!matchesSchema(THREAD, r.body) || r.body.conversationId !== conversationId) return { kind: "unavailable" };
    return { kind: "ready", messages: r.body.messages as Message[], nextBefore: r.body.nextBefore };
  } catch {
    return { kind: "unavailable" };
  }
}

const messageWrite = (conversationId: string) => `messages.conversation-messages.post:${conversationId.toLowerCase()}`;
const NONE: ReadonlySet<string> = new Set();

/** After a refresh of a conversation: the student's own messages in it, so that a message whose answer was lost and which is now on screen counts as sent. Gives back the texts settled this way. */
export function noteShown(conversationId: string, messages: readonly Message[], selfId: string): string[] {
  return releaseShown(messageWrite(conversationId), messages.filter((m) => m.senderId === selfId).map((m) => ({ id: m.messageId, content: { body: m.body } }))).map((settled) => settled.body);
}

/**
 * A message sent again after a lost or unreadable answer repeats the same `requestKey`, so it is never written twice.
 * `shown`: the messages on screen when the student pressed send; the same text sent on purpose once more is a message of its own.
 */
export async function sendMessage(call: ConversationsCall, conversationId: string, body: string, shown: ReadonlySet<string> = NONE): Promise<Sent<Message>> {
  try {
    const r = await answerWithKey(messageWrite(conversationId), { body }, (requestKey) =>
      call("messages.conversation-messages.post", { params: { conversationId }, query: undefined, body: { body, requestKey } }),
    { expected: (answer) => matchesSchema(SENT, answer.body), shown: { ids: shown, idOf: (answer) => answer.body.message.messageId } });
    if (!r.ok) return refusal(r);
    if (!matchesSchema(SENT, r.body)) return { kind: "unavailable" };
    return { kind: "sent", value: r.body.message as Message };
  } catch {
    return { kind: "unavailable" };
  }
}

/** A new conversation with the chosen people and its first message; the key is repeated as in `sendMessage`; `shown` are the last messages of the conversations on screen. */
export async function startConversation(call: ConversationsCall, participantIds: readonly string[], body: string, title: string | null = null, shown: ReadonlySet<string> = NONE): Promise<Sent<{ conversation: Conversation; message: Message }>> {
  try {
    const content = { participantIds: [...participantIds], title, body };
    const r = await answerWithKey("messages.conversations.post", content, (requestKey) =>
      call("messages.conversations.post", { params: undefined, query: undefined, body: { ...content, requestKey } }),
    { expected: (answer) => matchesSchema(STARTED, answer.body), shown: { ids: shown, idOf: (answer) => answer.body.message.messageId } });
    if (!r.ok) return refusal(r);
    if (!matchesSchema(STARTED, r.body)) return { kind: "unavailable" };
    return { kind: "sent", value: { conversation: r.body.conversation as Conversation, message: r.body.message as Message } };
  } catch {
    return { kind: "unavailable" };
  }
}

/** Marks a conversation read; true when the server took it. A failed mark leaves the count as the server has it. */
export async function markRead(call: ConversationsCall, conversationId: string): Promise<boolean> {
  try {
    const r = await call("messages.read.post", { params: { conversationId }, query: undefined, body: undefined });
    return r.ok;
  } catch {
    return false;
  }
}
