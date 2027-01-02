/**
 * The browser side of the comment route (F-9 step 1; route and RPCs: B-10,
 * docs/BACKEND.md 4.11), ported from Ductus 0cdb0f1. Every read and write is
 * collaboration.comments.post of the contract, through createApi of api.ts,
 * with the action as its path parameter; the client never names an author, a
 * role or an institution, the database takes them from the session. A
 * response that is not exactly the documented shape is treated as
 * unavailable, never shown.
 */

import { ANCHOR_QUOTE_MAX, isTextAnchorInput, type TextAnchor } from "../../packages/editor-core/src/document/collaboration";
import { isNodeId } from "../../packages/editor-core/src/document/document/schema";

import type { CommentState } from "./shown-versions";
import { browserTransport, createApi, type ApiOptions, type ApiResult, type Input } from "./api";

export type CommentRole = "teacher" | "student";
export type ThreadState = "open" | "answered" | "resolved";
/** The kind a teacher gave a comment (D43); absent or null for older records. */
export type CommentKind = "must" | "sugg" | "q" | "praise";

export type ThreadComment = {
  readonly id: string;
  readonly role: CommentRole;
  readonly isOwn: boolean;
  /** Null once the student who wrote it deleted it; it keeps its place (DAN-215). */
  readonly body: string | null;
  /** Start of the 5-minute window (P-03) the comment was written in. */
  readonly createdWindow: string;
  /** Start of the 5-minute window of the deletion; null while the comment stands. */
  readonly deletedWindow: string | null;
};

/** ED-POB-57: a snapshot of a title or a whole block, never a text range. */
export type ThreadPlace =
  | { readonly type: "title"; readonly quote: string }
  | { readonly type: "node"; readonly nodeId: string; readonly quote: string };

export type CommentThread = {
  readonly id: string;
  /** 1, 2, 3… in the order the threads were opened; threads are never deleted (B-10). */
  readonly number: number;
  readonly state: ThreadState;
  /** Null when the stored anchor is not a valid TextAnchor: shown, never placed. */
  readonly anchor: TextAnchor | null;
  /** Absent on older servers. When present, only the opening comment carries it. */
  readonly place?: ThreadPlace | null;
  /** Keep an unreadable stored anchor distinct from a deliberate null (whole work). */
  readonly invalidAnchor?: boolean;
  /**
   * The revision of the work the thread was written on (INT-15, API 1.97.0); a
   * reply has its thread's. Null for a thread written before revisions were
   * recorded, a draft, or a server that does not send it.
   */
  readonly revision: number | null;
  /** The kind of the thread's first comment, or null when the server names none (D43). */
  readonly kind?: CommentKind | null;
  /** The round of the thread as the server derives it (D53); null when it knows none. */
  readonly round?: number | null;
  /** True when the first comment's kind is "must" (D43, D62). */
  readonly mandatory?: boolean;
  /** True when the teacher of the work confirmed the resolution (D47). */
  readonly confirmed?: boolean;
  /** The further places of the thread, in the order they were added (D56). */
  readonly also?: readonly TextAnchor[];
  /**
   * The text change the teacher proposed with the thread (ED-D-PRIJEDLOG, API 1.244.0): it replaces the
   * anchor's quote and is decided over the suggestion routes. Null when the thread has none.
   */
  readonly suggestion?: ThreadSuggestion | null;
  readonly comments: readonly ThreadComment[];
};

export type ThreadSuggestionState = "pending" | "accepted" | "rejected";
export type ThreadSuggestion = { readonly id: string; readonly text: string; readonly state: ThreadSuggestionState };

export type ListOutcome =
  | { kind: "ok"; threads: CommentThread[] }
  | { kind: "signedOut" | "forbidden" | "unavailable" };

export type ReplyOutcome = "ok" | "signedOut" | "forbidden" | "conflict" | "invalid" | "unavailable";
export type CreateOutcome = "ok" | "signedOut" | "forbidden" | "invalid" | "unavailable";
/** A comment with a suggestion has a conflict of its own: submitted work, changed text, too many suggestions (409). */
export type SuggestionCommentOutcome = CreateOutcome | "conflict";

const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const ROLES: ReadonlySet<string> = new Set(["teacher", "student"]);
const STATES: ReadonlySet<string> = new Set(["open", "answered", "resolved"]);
const KINDS: ReadonlySet<string> = new Set(["must", "sugg", "q", "praise"]);
const SUGGESTION_STATES: ReadonlySet<string> = new Set(["pending", "accepted", "rejected"]);
/** The longest suggestion text the route takes, in code points. */
export const SUGGESTION_MAX = 2000;
/** Control and bidi characters, which the route refuses in a suggestion. */
const REFUSED_CHARS = /[\u0000-\u001f\u007f-\u009f؜‎‏‪-‮⁦-⁩]/u;

/** A thread's suggestion from a list row: null when there is none, undefined when the value is out of shape. */
function suggestionOf(value: unknown): ThreadSuggestion | null | undefined {
  if (value === undefined || value === null) return null;
  if (!isObject(value)) return undefined;
  const { suggestionId, text, state } = value;
  if (typeof suggestionId !== "string" || !UUID.test(suggestionId) || typeof text !== "string"
    || [...text].length > SUGGESTION_MAX || typeof state !== "string" || !SUGGESTION_STATES.has(state)) return undefined;
  return { id: suggestionId, text, state: state as ThreadSuggestionState };
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** The response shape of collaboration.comments.post. Image and table nodes may have no text. */
function threadPlace(value: unknown): ThreadPlace | null | undefined {
  if (value === undefined || value === null) return null;
  if (!isObject(value)) return undefined;
  const { type, quote, nodeId } = value;
  if (typeof quote !== "string" || quote.length > ANCHOR_QUOTE_MAX * 2 || [...quote].length > ANCHOR_QUOTE_MAX
    || /[\uD800-\uDFFF]/u.test(quote)) return undefined;
  const keys = Object.keys(value).sort().join(",");
  if (type === "title" && keys === "quote,type" && quote !== "") return { type, quote };
  if (type === "node" && keys === "nodeId,quote,type" && isNodeId(nodeId)) return { type, nodeId, quote };
  return undefined;
}

/** A revision as the contract bounds it: a safe integer from 1. */
export const isRevision = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 1;

/**
 * Threads from the body of `list`, whose rows come ordered by thread and
 * position. Null for any row out of shape or out of order.
 */
export function threadsFromList(value: unknown): CommentThread[] | null {
  if (!isObject(value) || !Array.isArray(value.comments)) return null;
  const threads: {
    id: string; state: ThreadState; anchor: TextAnchor | null; place: ThreadPlace | null; invalidAnchor?: boolean; revision: number | null; kind: CommentKind | null;
    round: number | null; mandatory: boolean; confirmed: boolean; also: TextAnchor[]; suggestion: ThreadSuggestion | null;
    comments: ThreadComment[];
  }[] = [];
  for (const row of value.comments as unknown[]) {
    if (!isObject(row)) return null;
    const { threadId, commentId, position, authorRole, isOwn, body, anchor, state, createdWindow, deletedWindow } = row;
    const revision = row.revision === undefined ? null : row.revision;
    const kind = row.kind === undefined ? null : row.kind;
    // Fields of later server versions: absent means "not known", a wrong type is out of shape.
    const round = row.round === undefined ? null : row.round;
    const mandatory = row.mandatory === undefined ? false : row.mandatory;
    const confirmed = row.confirmed === undefined ? false : row.confirmed;
    const alsoRaw = row.also === undefined ? [] : row.also;
    const suggestion = suggestionOf(row.suggestion);
    const place = threadPlace(row.place);
    const standing = deletedWindow === null && typeof body === "string";
    const deleted = body === null && typeof deletedWindow === "string" && !Number.isNaN(Date.parse(deletedWindow));
    if (typeof threadId !== "string" || !UUID.test(threadId) || typeof commentId !== "string" || !UUID.test(commentId)
      || typeof position !== "number" || !Number.isSafeInteger(position) || position < 1
      || typeof authorRole !== "string" || !ROLES.has(authorRole) || typeof isOwn !== "boolean"
      || !(standing || deleted) || typeof state !== "string" || !STATES.has(state)
      || typeof createdWindow !== "string" || Number.isNaN(Date.parse(createdWindow))
      || !(revision === null || isRevision(revision))
      || !(kind === null || (typeof kind === "string" && KINDS.has(kind)))
      || !(round === null || isRevision(round)) || typeof mandatory !== "boolean" || typeof confirmed !== "boolean"
      || !Array.isArray(alsoRaw) || alsoRaw.length > 20
      || place === undefined || (place !== null && (position !== 1 || anchor !== null))
      // Only a thread's first comment carries its suggestion.
      || suggestion === undefined || (position !== 1 && suggestion !== null)) {
      return null;
    }
    const comment: ThreadComment = {
      id: commentId, role: authorRole as CommentRole, isOwn, body: body as string | null, createdWindow,
      deletedWindow: deletedWindow as string | null,
    };
    const last = threads.at(-1);
    if (position === 1) {
      if (threads.some((t) => t.id === threadId)) return null;
      const text = isTextAnchorInput(anchor) ? anchor : null;
      threads.push({
        id: threadId, state: state as ThreadState, anchor: text, place,
        ...(anchor !== null && !text ? { invalidAnchor: true } : {}),
        revision: revision as number | null, kind: kind as CommentKind | null,
        round: round as number | null, mandatory, confirmed,
        // An entry that is not a valid anchor is left out, like a thread anchor that cannot be placed.
        also: (alsoRaw as unknown[]).filter(isTextAnchorInput), suggestion, comments: [comment],
      });
    } else if (last?.id === threadId && anchor === null && position === last.comments.length + 1
      && revision === last.revision) {
      last.comments.push(comment);
    } else {
      return null;
    }
  }
  return threads.map((t, index) => ({ ...t, number: index + 1 }));
}

type CommentAction = "list" | "reply" | "create" | "resolve" | "reopen";
type CommentResult = ApiResult<"collaboration.comments.post">;
type WriteResult = CommentResult | ApiResult<"collaboration.comment-confirmation.post"> | ApiResult<"collaboration.comment-place.post">;

/** One call of the route; null when no answer came (offline, aborted). */
async function post(action: CommentAction, input: Record<string, unknown>, options: ApiOptions): Promise<CommentResult | null> {
  try {
    const call = { params: { action }, query: undefined, body: input } as unknown as Input<"collaboration.comments.post">;
    return await createApi(options)("collaboration.comments.post", call);
  } catch {
    return null;
  }
}

/**
 * The outcome of a write from the status, as the Ductus route answered it.
 * Input the contract refuses never leaves (client_rejected): the server would
 * have answered 422.
 */
function writeOutcome(result: WriteResult | null, success: 200 | 204): ReplyOutcome {
  if (result === null) return "unavailable";
  if (result.ok) return result.status === success ? "ok" : "unavailable";
  if (result.code === "client_rejected") return "invalid";
  switch (result.status) {
    case 401: return "signedOut";
    case 403: return "forbidden";
    case 409: return "conflict";
    case 422: return "invalid";
    default: return "unavailable";
  }
}

/** `options` is for tests and other origins; the page's own origin and transport by default. */
export async function listComments(
  documentId: string, current: () => boolean = () => true, options: ApiOptions = {},
): Promise<ListOutcome> {
  if (!current()) return { kind: "signedOut" };
  const result = await post("list", { documentId }, options);
  if (result?.status === 401) return { kind: "signedOut" };
  if (result?.status === 403) return { kind: "forbidden" };
  if (!result?.ok || result.status !== 200) return { kind: "unavailable" };
  const threads = threadsFromList(result.body);
  return threads ? { kind: "ok", threads } : { kind: "unavailable" };
}

/**
 * `current` is asked right before the request: a reply typed under a session
 * that has since ended in this browser is never sent, since the cookie it
 * would carry may now be another person's (F-093).
 */
export async function replyComment(
  threadId: string, body: string, current: () => boolean = () => true, options: ApiOptions = {},
): Promise<ReplyOutcome> {
  if (!current()) return "signedOut";
  return writeOutcome(await post("reply", { threadId, body: body.normalize("NFC") }, options), 200);
}

/**
 * Opens a thread on a passage (teacher only; DAN-86 step 2c). The anchor is
 * made from the text the teacher sees; the route takes nothing else.
 */
export async function createComment(
  documentId: string, body: string, anchor: TextAnchor, current: () => boolean = () => true, options: ApiOptions = {},
): Promise<CreateOutcome> {
  if (!current()) return "signedOut";
  const outcome = writeOutcome(await post("create", { documentId, body: body.normalize("NFC"), anchor }, options), 200);
  // Creating has no conflict of its own: a 409 is not one of its answers.
  return outcome === "conflict" ? "unavailable" : outcome;
}

// Both creation routes return the new thread ID. Never infer it from the order of a later list.
function createdThread(result: CommentResult | null, onCreated?: (threadId: string) => void): ReplyOutcome {
  const outcome = writeOutcome(result, 200);
  if (outcome === "ok" && result?.ok && result.status === 200 && "id" in result.body) onCreated?.(result.body.id);
  return outcome;
}

type CreationOptions = ApiOptions & { readonly commentState?: CommentState };

// No fingerprint is sent on a legacy read, on replies or on other requests.
// A stale confirmation must not silently downgrade into an unguarded write.
function creationTransport(documentId: string, revision: number, options: CreationOptions): ApiOptions | null {
  const state = options.commentState;
  if (state === undefined) return options;
  if (state.documentId !== documentId || state.revision !== revision || !/^[a-f0-9]{64}$/.test(state.hash)) return null;
  const value = (state.shared ? "shared:" : state.submitted ? "submitted:" : "live:") + state.hash;
  return { ...options, fetchImpl: (input, init) => {
    const headers = new Headers(init?.headers);
    headers.set("ductus-shown-state", value);
    return (options.fetchImpl ?? browserTransport)(input, { ...init, headers });
  } };
}

/**
 * Opens a thread on a revision of the work (INT-15; API 1.97.0): the teacher
 * names the revision shown, and the server checks that it exists and that the
 * teacher may read it (422 otherwise). The anchor is made from the text on
 * screen; null makes it a general comment, which is what a comment on an older
 * version than the one on screen must be, since the server checks an anchor
 * against the text the teacher reads now (409).
 */
export async function createRevisionComment(
  documentId: string, body: string, anchor: TextAnchor | null, revision: number,
  current: () => boolean = () => true, options: CreationOptions = {}, onCreated?: (threadId: string) => void, kind?: CommentKind,
): Promise<SuggestionCommentOutcome> {
  if (!current()) return "signedOut";
  if (options.commentState?.shared || !isRevision(revision) || (kind !== undefined && !KINDS.has(kind))) return "invalid";
  const transport = creationTransport(documentId, revision, options);
  if (!transport) return "invalid";
  const result = await post("create", {
    documentId, body: body.normalize("NFC"), anchor, revision, ...(kind === undefined ? {} : { kind }),
  }, transport);
  const outcome = createdThread(result, onCreated);
  return outcome === "conflict" && !options.commentState ? "unavailable" : outcome;
}

/** Opens a thread on a whole block (picture, table, formula, box, music); the server compares the quote with the block. */
export async function createPlacedComment(
  documentId: string, body: string, place: Extract<ThreadPlace, { type: "node" }>, revision: number,
  current: () => boolean = () => true, options: CreationOptions = {}, onCreated?: (threadId: string) => void, kind?: CommentKind,
): Promise<SuggestionCommentOutcome> {
  if (!current()) return "signedOut";
  if (options.commentState?.shared || !isRevision(revision) || (kind !== undefined && !KINDS.has(kind))) return "invalid";
  const transport = creationTransport(documentId, revision, options);
  if (!transport) return "invalid";
  const result = await createApi(transport)("collaboration.placed-comment.post", {
    params: undefined, query: undefined,
    body: { documentId, body: body.normalize("NFC"), place, revision, ...(kind === undefined ? {} : { kind }) },
  });
  const outcome = createdThread(result, onCreated);
  return outcome === "conflict" && !options.commentState ? "unavailable" : outcome;
}

/**
 * Opens a thread on a revision with a proposed text change (ED-D-PRIJEDLOG, API 1.244.0; teacher only):
 * `suggestion` replaces the anchor's quote and is decided by the student over the suggestion routes.
 * The server computes the base of the suggestion from the live text; the client sends none. Text the
 * route would refuse (empty, the quote itself, too long, control or bidi characters) is not sent.
 * 409 is an answer of its own here: the work was submitted, its text changed, or it has too many suggestions.
 */
export async function createSuggestionComment(
  documentId: string, body: string, anchor: TextAnchor, revision: number, suggestion: string,
  current: () => boolean = () => true, options: CreationOptions = {}, onCreated?: (threadId: string) => void, kind?: CommentKind,
): Promise<SuggestionCommentOutcome> {
  if (!current()) return "signedOut";
  const text = suggestion.normalize("NFC");
  if (!isRevision(revision) || (kind !== undefined && !KINDS.has(kind)) || text === "" || text === anchor.quote.normalize("NFC")
    || [...text].length > SUGGESTION_MAX || REFUSED_CHARS.test(text)) return "invalid";
  const transport = creationTransport(documentId, revision, options);
  if (!transport) return "invalid";
  const result = await post("create", {
    documentId, body: body.normalize("NFC"), anchor, revision, suggestion: text, ...(kind === undefined ? {} : { kind }),
  }, transport);
  return createdThread(result, onCreated);
}

/**
 * Opens a general comment, one that belongs to no passage (D49): the route takes `anchor: null`.
 * `revision` is optional; without it the server places the comment on the work as it stands.
 */
export async function createGeneralComment(
  documentId: string, body: string, revision?: number, current: () => boolean = () => true, options: ApiOptions = {},
): Promise<CreateOutcome> {
  if (!current()) return "signedOut";
  if (revision !== undefined && !isRevision(revision)) return "invalid";
  const input = { documentId, body: body.normalize("NFC"), anchor: null, ...(revision === undefined ? {} : { revision }) };
  const outcome = writeOutcome(await post("create", input, options), 200);
  return outcome === "conflict" ? "unavailable" : outcome;
}

/**
 * The teacher of the work confirms a resolved "must" thread, or sends it back to the student with an
 * optional note (D47; collaboration.comment-confirmation.post, 204). 409 when the thread is not
 * resolved, not "must" or already confirmed.
 */
export async function confirmThread(
  threadId: string, action: "confirm" | "send-back", note?: string | null,
  current: () => boolean = () => true, options: ApiOptions = {},
): Promise<ReplyOutcome> {
  if (!current()) return "signedOut";
  const body = action === "send-back" && note !== undefined && note !== null && note.trim() !== ""
    ? { threadId, note: note.trim().normalize("NFC") }
    : { threadId };
  try {
    const call = { params: { action }, query: undefined, body } as unknown as Input<"collaboration.comment-confirmation.post">;
    return writeOutcome(await createApi(options)("collaboration.comment-confirmation.post", call), 204);
  } catch {
    return "unavailable";
  }
}

/**
 * Adds a further place to a thread (teacher only; D56; collaboration.comment-place.post, 204).
 * 409 for a resolved, general or student-opened thread or a duplicate place; 422 for a bad anchor.
 */
export async function addCommentPlace(
  documentId: string, threadId: string, anchor: TextAnchor,
  current: () => boolean = () => true, options: ApiOptions = {},
): Promise<ReplyOutcome> {
  if (!current()) return "signedOut";
  try {
    const call = { params: undefined, query: undefined, body: { anchor, documentId, threadId } } as unknown as Input<"collaboration.comment-place.post">;
    return writeOutcome(await createApi(options)("collaboration.comment-place.post", call), 204);
  } catch {
    return "unavailable";
  }
}

/** Marks a thread resolved or opens it again (teacher only); the route answers 204. */
export async function changeThreadState(
  threadId: string, action: "resolve" | "reopen", current: () => boolean = () => true, options: ApiOptions = {},
): Promise<ReplyOutcome> {
  if (!current()) return "signedOut";
  return writeOutcome(await post(action, { threadId }, options), 204);
}
