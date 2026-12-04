// The real CommentsPort over the shared client src/client/comments.ts (PIL-K-KOMENTARI-EDITOR):
// listComments, replyComment, createComment and changeThreadState, unchanged (INT-15/INT-15b). A
// thread of the route is one Comment of the card: its first comment is the text, the rest are the
// replies. The route answers a write without the thread, so a write is reported only from a fresh
// list that holds it (B-6); a write that went out but cannot be seen again is "unknown". The route
// has no kinds, rounds, mentor confirmation, extra places or saved comments: those operations are
// refused here and the card keeps them hidden from the student. fake-port.ts stays for the tests.
import {
  changeThreadState, createComment, createGeneralComment, listComments, replyComment,
  type CommentThread, type ReplyOutcome, type ThreadComment,
} from "@/client/comments";
import { createApi, type ApiOptions } from "@/client/api";
import { readRevisionDue } from "@/client/revision-due";
import { readTimeMachineVersions } from "@/client/time-machine";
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

/**
 * The round a revision belongs to (D53): one plus the submissions made before it. A thread written
 * before revisions were kept (null), or a failed read of the versions, has no known round: round 1.
 */
export function roundOfRevision(revision: number | null, submissions: readonly number[] | null): number {
  if (revision === null || submissions === null) return 1;
  return 1 + submissions.filter((s) => s < revision).length;
}

const bodyOf = (c: ThreadComment): string => c.body ?? text.deleted;
const timeOf = (c: ThreadComment): number => Date.parse(c.createdWindow);

/** One thread of the route as a card comment; `anchors` remembers each place's anchor. */
export function commentOf(thread: CommentThread, deps: CommentsPortDeps, anchors?: WeakMap<Place, TextAnchor>, submissions: readonly number[] | null = null): Comment {
  const [first, ...rest] = thread.comments;
  const range = thread.anchor && deps.locate ? deps.locate(thread.anchor) : null;
  const place: Place = range
    ? { from: range.from, to: range.to, quote: thread.anchor!.quote, lost: false }
    : { from: 0, to: 0, quote: thread.anchor?.quote ?? "", lost: true };
  if (thread.anchor) anchors?.set(place, thread.anchor);
  const replies: Reply[] = rest.map((r) => ({ id: r.id, role: r.role, text: bodyOf(r), ts: timeOf(r) }));
  return {
    id: thread.id,
    role: first?.role ?? "teacher",
    kind: thread.kind ?? null,
    text: first ? bodyOf(first) : "",
    place,
    general: thread.anchor === null,
    also: [],
    resolved: thread.state === "resolved",
    confirmed: null,
    round: roundOfRevision(thread.revision, submissions),
    ts: first ? timeOf(first) : 0,
    replies,
    template: null,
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
  // The submissions of the last read with rounds, so a card written to keeps its round (Codex review of 1724e833).
  let submissions: readonly number[] | null = null;
  const list = async (documentId: string) => {
    try { return await listComments(documentId, current, deps.options); } catch { return { kind: "unavailable" as const }; }
  };
  /** After a write the route confirmed: the thread as the server now holds it, or unknown. */
  const after = async (documentId: string, pick: (threads: readonly CommentThread[]) => CommentThread | undefined): Promise<Write> => {
    const read = await list(documentId);
    if (read.kind === "signedOut") return { kind: "signedOut" };
    const thread = read.kind === "ok" ? pick(read.threads) : undefined;
    return thread ? { kind: "ok", comment: commentOf(thread, deps, anchors, submissions) } : { kind: "unknown" };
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
      if (read.kind === "ok" && !deps.withRounds) return { kind: "ready", comments: read.threads.map((t) => commentOf(t, deps, anchors)), round: 1, templates: [] };
      if (read.kind === "ok") {
        // Rounds come from the submissions among the versions, the open round from revision-due;
        // when a read fails the card falls back to round 1 instead of inventing one.
        const api = createApi(deps.options);
        const [versions, due] = await Promise.all([readTimeMachineVersions(documentId, api), readRevisionDue(documentId, api)]);
        submissions = versions.kind === "ready" && !versions.more ? versions.versions.filter((v) => v.kind === "submission").map((v) => v.revision) : null;
        const comments = read.threads.map((t) => commentOf(t, deps, anchors, submissions));
        const open = due.kind === "ready" && due.returned ? due.returned.round : 1;
        return { kind: "ready", comments, round: Math.max(open, ...comments.map((c) => c.round)), templates: [] };
      }
      return read.kind === "signedOut" ? { kind: "signedOut" } : { kind: "unavailable" };
    },
    reply: (documentId, threadId, body) =>
      write(documentId, () => replyComment(threadId, body, current, deps.options), (ts) => ts.find((t) => t.id === threadId)),
    setResolved: (documentId, threadId, resolved) =>
      write(documentId, () => changeThreadState(threadId, resolved ? "resolve" : "reopen", current, deps.options), (ts) => ts.find((t) => t.id === threadId)),
    async create(documentId, input) {
      const anchor = deps.anchorFor?.(input.place) ?? null;
      if (!anchor) return refused;
      const body = input.text.normalize("NFC");
      // The route answers without the new thread: the newest of this person's threads with this text.
      return write(documentId, () => createComment(documentId, body, anchor, current, deps.options),
        (ts) => ts.filter((t) => t.comments[0]?.isOwn && t.comments[0].body === body).at(-1));
    },
    // D49: a comment on the whole work has anchor null; found again as the newest own thread of that text with no anchor.
    async createGeneral(documentId, text) {
      const body = text.normalize("NFC");
      return write(documentId, () => createGeneralComment(documentId, body, undefined, current, deps.options),
        (ts) => ts.filter((t) => t.anchor === null && t.comments[0]?.isOwn && t.comments[0].body === body).at(-1));
    },
    // No route for these: the student never sees them (abilities), and nothing is sent.
    confirm: async () => refused,
    sendBack: async () => refused,
    addPlace: async () => refused,
    saveTemplate: async () => ({ kind: "rejected" }),
    deleteTemplate: async () => ({ kind: "rejected" }),
  };
}
