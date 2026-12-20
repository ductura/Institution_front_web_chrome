import type { Node as DocumentNode } from "@tiptap/pm/model";
import type { CommentThread } from "@/client/comments";

// A readable convention on the existing work conversation. Only the server's
// author role determines whose turn a message belongs to, never the text alone.
export const firstQuestion = "Vježba obrane, obrana tvrdnje\n";
const follow = "Vježba obrane, potpitanje\n";
const reverse = "Vježba obrane, suprotni stav\n";
const end = "Vježba obrane, prekinuto";
const close = "Vježba obrane, zaključeno";
const review = "\n\nPovratna informacija\n";
const evidence = /^Dokaz iz rada(?:, odlomak ([1-9]\d{0,7}), znak ([1-9]\d{0,7}))?\n„/u;
const answer = "”\n\nObrazloženje\n";
type Position = { paragraph: number; character: number };
type Reply = { argument: string; quote: string; position?: Position };

// The human-readable address counts non-empty paragraphs in reading order
// (as in the Studio reader). Positions count Unicode code points starting at 1.
export function evidencePosition(doc: DocumentNode, from: number, to: number): Position | null {
  const start = doc.resolve(from), end = doc.resolve(to);
  if (!start.sameParent(end) || !start.parent.isTextblock || start.parent.type.name === "heading") return null;
  const selected = doc.textBetween(from, to, " ");
  if (!selected.trim()) return null;
  const before = start.parent.textBetween(0, start.parentOffset) + selected.slice(0, selected.length - selected.trimStart().length);
  let paragraph = 0;
  doc.nodesBetween(0, from, node => {
    if (!node.isTextblock) return true;
    if (node.type.name !== "heading" && node.textContent.trim()) paragraph++;
    return false;
  });
  return { paragraph, character: [...before.normalize("NFC")].length + 1 };
}

export function withEvidence(quote: string, draft: string, position?: Position | null) {
  const pos = evidence.test(draft) ? draft.indexOf(answer) : -1;
  const place = position ? `, odlomak ${position.paragraph}, znak ${position.character}` : "";
  return "Dokaz iz rada" + place + "\n„" + quote.trim() + answer + (pos < 0 ? draft : draft.slice(pos + answer.length));
}

export function evidenceOnly(draft: string) {
  return evidence.test(draft) && draft.trimEnd().endsWith(answer.trimEnd());
}

type Turn = {
  id: string;
  question: string;
  reverse: boolean;
  reply?: Reply;
  review?: string;
};

function studentReply(body: string): Reply {
  const match = evidence.exec(body);
  const pos = body.indexOf(answer);
  if (!match || pos <= match[0].length || !body.slice(pos + answer.length).trim()) return { argument: body, quote: "" };
  return {
    argument: body.slice(pos + answer.length), quote: body.slice(match[0].length, pos),
    ...(match[1] ? { position: { paragraph: Number(match[1]), character: Number(match[2]) } } : {}),
  };
}

export function defenceRound(thread: CommentThread) {
  const [first, ...replies] = thread.comments;
  if (!thread.anchor || !first?.isOwn || first.role !== "teacher" || !first.body?.startsWith(firstQuestion)) return null;
  const question = first.body.slice(firstQuestion.length).trim();
  if (!question) return null;
  const turns: Turn[] = [{ id: "1", question, reverse: false }];
  let closed: false | "ended" | "stopped" = false;
  for (const comment of replies) {
    if (!comment.body) continue;
    const turn = turns[turns.length - 1]!;
    if (comment.role === "student") {
      const reply = studentReply(comment.body);
      turn.reply = turn.reply ? {
        ...(reply.quote ? reply : turn.reply), argument: turn.reply.argument + "\n" + reply.argument,
      } : reply;
      continue;
    }
    if (!comment.isOwn) continue;
    const [body, ...feedback] = comment.body.split(review);
    if (!body) continue;
    if (body === close || body === end) {
      turn.review = feedback.join(review);
      closed = body === close ? "ended" : "stopped";
      break;
    }
    const prefix = body.startsWith(reverse) ? reverse : body.startsWith(follow) ? follow : null;
    if (!prefix) continue;
    turn.review = feedback.join(review);
    turns.push({ id: String(turns.length + 1), question: body.slice(prefix.length), reverse: prefix === reverse || turn.reverse });
  }
  return {
    number: thread.number, count: thread.comments.length, turns, closed: closed || (thread.state === "resolved" ? "stopped" : false),
    claim: { id: thread.anchor.nodeId, quote: thread.anchor.quote, start: thread.anchor.startHint },
    version: thread.revision === null ? "Nacrt" : "V" + thread.revision,
  };
}

export type DefenceRound = NonNullable<ReturnType<typeof defenceRound>>;

type Passage = { id: string; text: string; level?: number };
export type Manuscript = readonly Passage[];

// A former, unpositioned citation is usable only if the occurrence is unique.
// An explicit address never falls back to a different copy of the same words.
function uniqueStart(text: string, quote: string) {
  const at = text.indexOf(quote);
  return at !== -1 && text.lastIndexOf(quote) === at ? at : -1;
}

export function verifiedEvidence(round: DefenceRound, manuscript: Manuscript) {
  const reply = round.turns.at(-1)?.reply;
  return verifyPassage(round.claim, reply, manuscript, false);
}

// A transfer exercise needs a different paragraph, even when a second sentence
// in the original paragraph would count as evidence for a defence.
export function verifiedTransfer(topic: {
  block: string; quote: string; start: number; replies: readonly { role: string; body: string }[];
}, manuscript: Manuscript) {
  const latest = topic.replies.at(-1);
  if (!latest || latest.role !== "student") return false;
  return verifyPassage({ id: topic.block, quote: topic.quote, start: topic.start }, studentReply(latest.body), manuscript, true);
}

function verifyPassage(claim: { id: string; quote: string; start: number }, reply: Reply | undefined, manuscript: Manuscript, transfer: boolean) {
  if (!reply?.argument.trim() || !reply.quote.trim() || !claim.quote.trim()) return false;
  if (reply.quote.trim().normalize("NFC") === claim.quote.trim().normalize("NFC")) return false;
  const paragraphs = manuscript.filter(p => p.text.trim() && ![1, 2, 3].includes(p.level ?? 0));
  const owner = paragraphs.find(p => p.id === claim.id);
  if (!owner) return false;
  const claimStart = owner.text.startsWith(claim.quote, claim.start) ? claim.start : uniqueStart(owner.text, claim.quote);
  if (claimStart < 0) return false;
  const { quote, position } = reply;
  if (transfer && !position) return false;
  if (position) {
    const block = paragraphs[position.paragraph - 1];
    if (!block || (transfer && block.id === claim.id) || position.character < 1 || position.character > block.text.length) return false;
    const start = [...block.text].slice(0, position.character - 1).join("").length;
    return block.text.startsWith(quote, start) && (block.id !== claim.id || start !== claimStart);
  }
  const occurrences = paragraphs.filter(p => p.text.includes(quote));
  const block = occurrences[0];
  if (!block || occurrences.length !== 1) return false;
  const start = uniqueStart(block.text, quote);
  return start !== -1 && (block.id !== claim.id || start !== claimStart);
}

export function nextMessage(round: DefenceRound, op: unknown, question: unknown, feedback: unknown, manuscript: Manuscript = []) {
  if (round.closed || typeof question !== "string" || typeof feedback !== "string") return null;
  const last = round.turns.at(-1);
  if (!last || !last.reply && op !== "end") return null;
  const note = feedback.trim() ? review + feedback.trim() : "";
  if (op === "end") return end;
  if ((op === "against" || op === "close") && !verifiedEvidence(round, manuscript)) return null;
  if (op === "close") return last.reverse ? close + note : null;
  if (!question.trim() || question.includes(review)) return null;
  if (op === "against" && !last.reverse) return reverse + question.trim() + note;
  return op === "more" ? follow + question.trim() + note : null;
}
