// The exact change of the replay that a line of "Za razgovor" speaks of. The summary gives the minutes of the segment only, so
// the change is looked for in the verified record; without one certain answer there is none, never a guess.
import type { ReplayPlayer } from "@/client/replay-record/replay-player";

import { changeTexts } from "../n09/panel-model";
import { historiesOf, pasted } from "../n09/video";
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
    // The player gives the source as recorded; the two of the fourth format are not in its type.
    const put = inside.filter((c) => (kind === "paste" ? pasted(c.source) : (c.source as string) === (kind === "import" ? "import" : "ai-transfer")) && (texts.get(c.index)?.inserted ?? "") !== "");
    const same = put.filter((c) => [...texts.get(c.index)!.inserted].length === characters);
    // Equal lengths cannot distinguish separate edits. Fall back to the session.
    return same.length === 1 ? same[0]!.index : (put.length === 1 ? put[0]!.index : null);
  };
}
