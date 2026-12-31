// R-3: what followed one change of the replay: the later rework of its paragraph, and the step an explanation is tied to.
import { replayStepReferences, type ReplayPlayer, type ReplayStepReference } from "@/client/replay-record/replay-player";

import type { Span } from "./session-mix";

export type PasteStory = {
  readonly step: ReplayStepReference | null;
  /** The last later change of the same paragraph; null when what was read holds none. */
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
    const blocks = new Set(own.blockIds);
    const last = changes.findLast((c) => c.index > index && c.blockIds.some((id) => blocks.has(id)));
    const at = last && segments[last.segment];
    if (last && !at) return null;
    return { step: steps?.at(index) ?? null, later: last && at ? { index: last.index, at } : null, whole: player.end === "complete" };
  };
}
