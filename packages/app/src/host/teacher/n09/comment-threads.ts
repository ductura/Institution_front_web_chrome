// R-10: the comments of the work beside its record. A comment names the revision it was written on and the paragraph it is about,
// and revision r is the record's segment r - 1, so its place is found without any time. Nothing here changes the record, and
// how long the student took is neither measured nor said.
import type { CommentRole, CommentThread } from "@/client/comments";
import type { ReplayGap, ReplayPlayerChange } from "@/client/replay-record/replay-player";
import { editOf } from "@/components/replay/replay-view";

import type { Histories } from "./video";
import { wholeWords } from "./whole-word";

export type Passage = { lead: string; removed: string; inserted: string; tail: string };
export type Said = { id: string; role: CommentRole; text: string | null };
export type Talk = {
  id: string; state: CommentThread["state"]; said: readonly Said[];
  /** The last change of the revision the comment was written on, 0 for a work not yet begun; null when it cannot be placed. */
  at: number | null;
  /** The last later change of the commented paragraph; null when there is none. */
  revised: number | null;
  /** What came of the paragraph from then to now. Null when it reads the same; `gone` when it is no longer in the work. */
  passage: Passage | "gone" | null;
  /** The comment is about a place in the text, not about the whole work. */
  placed: boolean;
};

const AROUND = 60;
/** The most of one changed part that is shown; the whole of it is on the paper. */
const CHANGED = 280;

/** A long part without its middle, so that both its ends are read. */
function middle(text: string): string {
  const chars = [...text];
  return chars.length <= CHANGED ? text : `${chars.slice(0, CHANGED / 2).join("").replace(/\s\S*$/, "")} … ${chars.slice(-CHANGED / 2).join("").replace(/^\S*\s/, "")}`;
}

/** What differs, in whole words, with a little of the text on both sides. */
export function passageOf(before: string, after: string): Passage | null {
  if (before === after) return null;
  const edit = wholeWords(after, editOf(before, after, after)!);
  const now = [...after];
  const lead = now.slice(0, edit.start).join("");
  const tail = now.slice(edit.start + [...(edit.inserted || edit.left)].length).join("");
  const cut = [...lead].length > AROUND ? `…${[...lead].slice(-AROUND).join("").replace(/^\S*\s/, "")}` : lead;
  const rest = [...tail].length > AROUND ? `${[...tail].slice(0, AROUND).join("").replace(/\s\S*$/, "")}…` : tail;
  return { lead: cut, removed: middle(edit.removed), inserted: middle(edit.inserted || edit.left), tail: rest };
}

export function talksOf(
  threads: readonly CommentThread[],
  record: { changes: readonly Pick<ReplayPlayerChange, "index" | "segment">[]; gaps: readonly { gap: ReplayGap }[]; histories: Histories },
): Talk[] {
  // A record that begins after the work did does not number its segments by the work's revisions.
  const later = record.gaps.some((g) => g.gap === "starts_later");
  return threads.map((thread) => {
    const { revision, anchor } = thread;
    const talk = { id: thread.id, state: thread.state, placed: anchor !== null, said: thread.comments.map((c) => ({ id: c.id, role: c.role, text: c.body })) };
    if (revision === null || later) return { ...talk, at: null, revised: null, passage: null };
    const at = record.changes.findLast((c) => c.segment < revision)?.index ?? 0;
    const own = (anchor === null ? undefined : record.histories.get(anchor.nodeId))?.flatMap((e) => (e.entry === "change" ? [e] : [])) ?? [];
    const next = own.filter((e) => e.index > at);
    const last = next.at(-1);
    if (last === undefined) return { ...talk, at, revised: null, passage: null };
    const before = own.findLast((e) => e.index <= at)?.after ?? next[0]!.before ?? "";
    return { ...talk, at, revised: last.index, passage: last.after === null ? "gone" : passageOf(before, last.after) };
  });
}
