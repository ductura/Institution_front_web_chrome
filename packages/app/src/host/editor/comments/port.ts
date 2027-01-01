// The real CommentsPort over the shared client src/client/comments.ts (PIL-K-KOMENTARI-EDITOR):
// listComments, replyComment, createComment and changeThreadState, unchanged (INT-15/INT-15b). A
// thread of the route is one Comment of the card: its first comment is the text, the rest are the
// replies. The route answers a write without the thread, so a write is reported only from a fresh
// list that holds it (B-6); a write that went out but cannot be seen again is "unknown". The route
// carries the kind, round, mentor confirmation and extra places of a thread, and takes the
// confirmation and an extra place as writes (teacher only). Saved comments have no route: those
// operations are refused here. fake-port.ts stays for the tests.
import {
  addCommentPlace, changeThreadState, confirmThread, createComment, createGeneralComment, listComments, replyComment,
  type CommentThread, type ReplyOutcome, type ThreadComment,
} from "@/client/comments";
import { createApi, type ApiOptions } from "@/client/api";
import { readRevisionDue } from "@/client/revision-due";
import type { TextAnchor } from "../../../../../editor-core/src/document/collaboration/index.ts";

import { commentsHr as text } from "./messages.hr";
import type { Comment, CommentsPort, Place, Read, Reply, Write } from "./model";

export type CommentsPortDeps = {
  /** Asked right before each request: false once the session of the page has ended (F-093). */
  readonly current?: () => boolean;
  /** Where an anchor stands in the text now; null when it cannot be placed reliably (attack 7). */
  readonly locate?: (anchor: TextAnchor) => { readonly from: number; readonly to: number } | null;
  /** The anchor for a place of the selection; null when the place cannot be anchored. */
  readonly anchorFor?: (place: Place) => TextAnchor | null;
  readonly options?: ApiOptions;
  /** Also read the versions and the open round, so cards carry their round (D53); the panel asks, the text marks do not. */
  readonly withRounds?: boolean;
};

const bodyOf = (c: ThreadComment): string => c.body ?? text.deleted;
const isGeneral = (thread: CommentThread): boolean => thread.anchor === null && !thread.place && !thread.invalidAnchor;
const timeOf = (c: ThreadComment): number => Date.parse(c.createdWindow);

/** One thread of the route as a card comment; `anchors` remembers each place's anchor. */
export function commentOf(thread: CommentThread, deps: CommentsPortDeps, anchors?: WeakMap<Place, TextAnchor>): Comment {
  const [first, ...rest] = thread.comments;
  const placeOf = (anchor: TextAnchor): Place => {
    const at = deps.locate ? deps.locate(anchor) : null;
    const found: Place = at
      ? { from: at.from, to: at.to, quote: anchor.quote, lost: false }
      : { from: 0, to: 0, quote: anchor.quote, lost: true };
    anchors?.set(found, anchor);
    return found;
  };
  // A title or a node has no text offsets. Keep its snapshot without guessing where it is today.
  const place: Place = thread.anchor ? placeOf(thread.anchor) : { from: 0, to: 0, quote: thread.place?.quote ?? "", lost: true };
  const replies: Reply[] = rest.map((r) => ({ id: r.id, role: r.role, text: bodyOf(r), ts: timeOf(r) }));
  return {
    id: thread.id,
    role: first?.role ?? "teacher",
    kind: thread.kind ?? null,
    text: first ? bodyOf(first) : "",
    place,
    general: isGeneral(thread),
    ...(!thread.anchor && thread.place ? { subject: thread.place.type } : {}),
    also: (thread.also ?? []).map(placeOf),
    resolved: thread.state === "resolved",
    answered: thread.state === "answered",
    // The server says only whether the mentor confirmed; "not yet" is null, as the card expects.
    confirmed: thread.confirmed ? true : null,
    // The round as the server derives it; a thread with none (no revision) counts as round 1.
    round: thread.round ?? 1,
    ts: first ? timeOf(first) : 0,
    replies,
    template: null,
    // A suggestion needs a text anchor, including when a whole block has a quote.
    suggestion: thread.anchor === null ? null : thread.suggestion ?? null,
  };
}

const refused: Write = { kind: "rejected" };

function failed(outcome: Exclude<ReplyOutcome, "ok">): Write {
  if (outcome === "signedOut") return { kind: "signedOut" };
  // No answer or a 5xx: the write may or may not have been applied.
  return outcome === "unavailable" ? { kind: "unknown" } : { kind: "rejected" };
}

type PlaceLocator = NonNullable<CommentsPortDeps["locate"]>;

export function commentsPort(deps: CommentsPortDeps = {}): CommentsPort & {
  readonly anchorOf: (place: Place) => TextAnchor | null;
  readonly projectPlace: (place: Place, locate: PlaceLocator) => Place;
} {
  const current = deps.current ?? (() => true);
  const anchors = new WeakMap<Place, TextAnchor>();
  const list = async (documentId: string) => {
    try { return await listComments(documentId, current, deps.options); } catch { return { kind: "unavailable" as const }; }
  };
  /** After a write the route confirmed: the thread as the server now holds it, or unknown. */
  const after = async (documentId: string, pick: (threads: readonly CommentThread[]) => CommentThread | undefined): Promise<Write> => {
    const read = await list(documentId);
    if (!current() || read.kind === "signedOut") return { kind: "signedOut" };
    const thread = read.kind === "ok" ? pick(read.threads) : undefined;
    return thread ? { kind: "ok", comment: commentOf(thread, deps, anchors) } : { kind: "unknown" };
  };
  const write = async (documentId: string, call: () => Promise<ReplyOutcome>, pick: (threads: readonly CommentThread[]) => CommentThread | undefined): Promise<Write> => {
    let outcome: ReplyOutcome;
    try { outcome = await call(); } catch { return { kind: "unknown" }; }
    return outcome === "ok" ? after(documentId, pick) : failed(outcome);
  };
  return {
    anchorOf: (place) => anchors.get(place) ?? null,
    projectPlace(place, locate) {
      const anchor = anchors.get(place);
      if (!anchor) return place;
      const range = locate(anchor);
      if (range ? !place.lost && range.from === place.from && range.to === place.to : place.lost) return place;
      const projected: Place = range
        ? { ...place, ...range, lost: false }
        : { ...place, from: 0, to: 0, lost: true };
      anchors.set(projected, anchor);
      return projected;
    },
    async read(documentId): Promise<Read> {
      const read = await list(documentId);
      if (!current()) return { kind: "signedOut" };
      if (read.kind === "ok" && !deps.withRounds) return { kind: "ready", comments: read.threads.map((t) => commentOf(t, deps, anchors)), round: 1, templates: [] };
      if (read.kind === "ok") {
        // The round of each card comes from the list itself; only the open round is read (revision-due),
        // and when that read fails the card falls back to the highest round of its comments.
        const due = await readRevisionDue(documentId, createApi(deps.options));
        if (!current() || due.kind === "signedOut") return { kind: "signedOut" };
        const comments = read.threads.map((t) => commentOf(t, deps, anchors));
        const open = due.kind === "ready" && due.returned ? due.returned.round : 1;
        return { kind: "ready", comments, round: Math.max(open, ...comments.map((c) => c.round)), templates: [] };
      }
      return { kind: read.kind };
    },
    reply: (documentId, threadId, body) =>
      write(documentId, () => replyComment(threadId, body, current, deps.options), (ts) => ts.find((t) => t.id === threadId)),
    async setResolved(documentId, threadId, resolved) {
      let invalid = false;
      const answer = await write(documentId, async () => {
        const outcome = await changeThreadState(threadId, resolved ? "resolve" : "reopen", current, deps.options);
        invalid = outcome === "invalid";
        return outcome;
      }, (ts) => ts.find((t) => t.id === threadId));
      return resolved && invalid ? { kind: "unexplained" } : answer;
    },
    async create(documentId, input) {
      const anchor = deps.anchorFor?.(input.place) ?? null;
      if (!anchor) return refused;
      const body = input.text.normalize("NFC");
      // Match only an own text thread, even if a later whole block has the same comment.
      return write(documentId, () => createComment(documentId, body, anchor, current, deps.options),
        (ts) => ts.filter((t) => t.anchor !== null && t.comments[0]?.isOwn && t.comments[0].body === body).at(-1));
    },
    // D49: a general comment has neither a text anchor nor a title or node place.
    async createGeneral(documentId, text) {
      const body = text.normalize("NFC");
      return write(documentId, () => createGeneralComment(documentId, body, undefined, current, deps.options),
        (ts) => ts.filter((t) => isGeneral(t) && t.comments[0]?.isOwn && t.comments[0].body === body).at(-1));
    },
    // D47: the teacher of the work confirms the resolution or sends the thread back (409 unless resolved, "must" and unconfirmed).
    confirm: (documentId, threadId) =>
      write(documentId, () => confirmThread(threadId, "confirm", undefined, current, deps.options), (ts) => ts.find((t) => t.id === threadId)),
    sendBack: (documentId, threadId, note) =>
      write(documentId, () => confirmThread(threadId, "send-back", note, current, deps.options), (ts) => ts.find((t) => t.id === threadId)),
    // D56: a further place of the thread; with no anchor for the place nothing is sent.
    async addPlace(documentId, threadId, place) {
      const anchor = anchors.get(place) ?? deps.anchorFor?.(place) ?? null;
      if (!anchor) return refused;
      return write(documentId, () => addCommentPlace(documentId, threadId, anchor, current, deps.options), (ts) => ts.find((t) => t.id === threadId));
    },
    saveTemplate: async () => ({ kind: "rejected" }),
    deleteTemplate: async () => ({ kind: "rejected" }),
  };
}
