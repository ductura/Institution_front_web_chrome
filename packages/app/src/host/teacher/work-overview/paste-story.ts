// R-3: what followed one change of the replay: the later rework of its paragraph, and the step an explanation is tied to.
import { editText } from "@/client/replay-record/replay-footnotes";
import { replayStepReferences, type ReplayPlayer, type ReplayStepReference } from "@/client/replay-record/replay-player";

import type { Span } from "./session-mix";

export type PasteStory = {
  readonly step: ReplayStepReference | null;
  /** The last later change of the same paragraph's text; null when what was read holds none. */
  readonly later: { readonly index: number; readonly at: Span } | null;
  /** The record was read to its end, so "none" speaks of the whole of it. */
  readonly whole: boolean;
};
export type StoryAt = (index: number) => PasteStory | null;

type Player = Extract<ReplayPlayer, { ok: true }>;

export function storyFinder(player: Player, segments: readonly Span[]): StoryAt {
  const changes = player.entries.flatMap((e) => (e.entry === "change" ? [e.change] : []));
  const steps = replayStepReferences(player);
  return (index) => {
    const own = changes.find((c) => c.index === index);
    if (!own || own.blockIds.length === 0) return null;
    // Enter at the end of a paragraph marks it as changed although its text stays, so only a change of the text counts, its
    // footnotes and table cells included.
    const rewritten = new Set(own.blockIds.flatMap((id) => player.paragraphHistory(id)
      .flatMap((e) => {
        if (e.entry !== "change") return [];
        const text = editText(e);
        return e.before !== e.after || text.removed !== "" || text.inserted !== "" ? [e.index] : [];
      })));
    const last = changes.findLast((c) => c.index > index && rewritten.has(c.index));
    const at = last && segments[last.segment];
    if (last && !at) return null;
    return { step: steps?.at(index) ?? null, later: last && at ? { index: last.index, at } : null, whole: player.end === "complete" };
  };
}
