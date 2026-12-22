import type { CommentThread } from "@/client/comments";
import { commentsHr } from "./editor/comments/messages.hr";

// Only these explicit prompts enter Studio. The server supplies authorship.
// Never use the body (including a copied prompt) to infer a speaker's identity.
export const topicPrefixes = {
  practice: "Proba obrane\n",
  whatIf: "Promijenjena pretpostavka\n",
  hints: "Smjernice za doradu\n",
  readiness: "Priprema za pregled\n",
  method: "Prvo metodologija\n",
  understanding: "Što smo razumjeli?\n",
  standards: "Mjerila i primjeri\n",
  rubric: "Kriteriji i procjene\n",
} as const;
type Kind = keyof typeof topicPrefixes;

export function topicKind(body: string): Kind | null {
  for (const kind of Object.keys(topicPrefixes) as Kind[]) {
    const prefix = topicPrefixes[kind];
    if (body.startsWith(prefix) && body.slice(prefix.length).trim()) return kind;
  }
  return null;
}

export function discussionTopic(thread: CommentThread) {
  const [first, ...rest] = thread.comments;
  if (!thread.anchor || !first?.isOwn || first.role !== "teacher" || !first.body || first.deletedWindow) return null;
  const kind = topicKind(first.body);
  if (!kind) return null;
  // A deleted reply stays in the thread as a marked entry (state + text from messages.hr), so
  // components only read `deleted` and never infer it from an empty body.
  const replies: { role: "student" | "teacher"; body: string; deleted: boolean }[] = [];
  for (const entry of rest) {
    if ((entry.role === "student" && !entry.isOwn) || (entry.role === "teacher" && entry.isOwn)) {
      if (entry.deletedWindow) replies.push({ role: entry.role, body: commentsHr.deleted, deleted: true });
      else if (entry.body) replies.push({ role: entry.role, body: entry.body, deleted: false });
    }
  }
  return {
    number: thread.number, count: thread.comments.length, kind, block: thread.anchor.nodeId,
    quote: thread.anchor.quote, start: thread.anchor.startHint, revision: thread.revision,
    closed: thread.state === "resolved", body: first.body, replies,
  };
}

export function discussionReply(topic: NonNullable<ReturnType<typeof discussionTopic>>, body: unknown) {
  if (topic.closed || typeof body !== "string") return null;
  if (topic.kind === "understanding" && !topic.replies.some(r => r.role === "student" && !r.deleted)) return null;
  return body.trim().normalize("NFC");
}
