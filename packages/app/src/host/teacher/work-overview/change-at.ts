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
    const inside = changes.filter((c) => segments[c.segment]?.from === from && segments[c.segment]?.to === to);
    // The summary counts paste only (not drop), in Unicode code points without block separators.
    // The replay's text delta can differ from the recorded insertion. A lone mismatch is still not a match.
    const source = kind === "assistant" ? "ai-transfer" : kind;
    const matches = inside.filter((c) => {
      if ((c.source as string) !== source) return false;
      const inserted = texts.get(c.index)?.inserted;
      return !!inserted && (kind !== "paste" || [...inserted].length === characters);
    });
    return matches.length === 1 ? matches[0]!.index : null;
  };
}
