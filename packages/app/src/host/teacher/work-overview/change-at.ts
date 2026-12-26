// The exact change of the replay that a line of "Za razgovor" speaks of. The summary gives the minutes of the segment only, so
// the change is looked for in the verified record; without one certain answer there is none, never a guess.
import type { ReplayPlayer } from "@/client/replay-record/replay-player";

import { changeTexts } from "../n09/panel-model";
import { historiesOf } from "../n09/video";
import type { Span } from "./session-mix";

/** What a line knows of its event; `characters` as the server counts them, in code points. */
export type EventAt = { readonly kind: "paste" | "import" | "assistant"; readonly from: string; readonly to: string; readonly characters?: number };
/** The index of the change, or null when the record does not name exactly one. */
export type ChangeAt = (event: EventAt) => number | null;

export function changeFinder(player: Pick<Extract<ReplayPlayer, { ok: true }>, "entries" | "paragraphHistory">, segments: readonly Span[]): ChangeAt {
  const changes = player.entries.flatMap((e) => (e.entry === "change" ? [e.change] : []));
  const texts = changeTexts(historiesOf(changes, player.paragraphHistory));
  return ({ kind, from, to, characters }) => {
    // A replacement may share a prefix or suffix with the old text. Its visible delta
    // can rule out a match but cannot distinguish two events of the same source.
    const source = kind === "assistant" ? "ai-transfer" : kind;
    const matches = changes.filter((c) => (c.source as string) === source &&
      segments[c.segment]?.from === from && segments[c.segment]?.to === to);
    if (matches.length !== 1) return null;
    const { index } = matches[0]!;
    const inserted = texts.get(index)?.inserted;
    // The summary counts paste only (not drop), in Unicode code points without block separators.
    if (!inserted || (kind === "paste" && [...inserted].length !== characters)) return null;
    return index;
  };
}
