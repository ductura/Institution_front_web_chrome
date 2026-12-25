// The exact change of the replay that a line of "Za razgovor" or a part of "Odakle je tekst" speaks of. The summary gives the minutes of the segment only, so
// the change is looked for in the verified record; without one certain answer there is none, never a guess.
import type { ReplayPlayer, ReplayPlayerChange } from "@/client/replay-record/replay-player";

import { changeTexts } from "../n09/panel-model";
import { historiesOf, pasted } from "../n09/video";
import type { Way } from "../work-origin/chapters";
import type { Span } from "./session-mix";

/** What a line knows of its event; `characters` as the server counts them, in code points. */
export type EventAt = { readonly kind: "paste" | "import" | "assistant"; readonly from: string; readonly to: string; readonly characters?: number };
/** The index of the change, or null when the record does not name exactly one. */
export type ChangeAt = (event: EventAt) => number | null;
/** The first change that put text into a paragraph in the given way, or null when its own history has none (it was split off, say). */
export type ParagraphAt = (id: string, way: Way) => number | null;
export type RecordPlaces = { readonly event: ChangeAt; readonly paragraph: ParagraphAt };

/** The player gives the source as recorded; the two of the fourth format are not in its type. */
const wayOf = (source: ReplayPlayerChange["source"]): Way => {
  const recorded: string = source;
  return pasted(source) ? "paste" : recorded === "import" ? "import" : recorded === "ai-transfer" ? "assistant" : recorded === "unattributed" ? "other" : "type";
};

export function recordPlaces(player: Pick<Extract<ReplayPlayer, { ok: true }>, "entries" | "paragraphHistory">, segments: readonly Span[]): RecordPlaces {
  const changes = player.entries.flatMap((e) => (e.entry === "change" ? [e.change] : []));
  const texts = changeTexts(historiesOf(changes, player.paragraphHistory));
  const event: ChangeAt = ({ kind, from, to, characters }) => {
    const inside = changes.filter((c) => segments[c.segment]?.from === from && segments[c.segment]?.to === to);
    const put = inside.filter((c) => wayOf(c.source) === kind && (texts.get(c.index)?.inserted ?? "") !== "");
    const same = put.filter((c) => [...texts.get(c.index)!.inserted].length === characters);
    // Two equal pastes of one minute stand beside each other: the first shows both.
    return same[0]?.index ?? (put.length === 1 ? put[0]!.index : null);
  };
  const paragraph: ParagraphAt = (id, way) => {
    for (const e of player.paragraphHistory(id)) if (e.entry === "change" && e.inserted !== "" && (way === "none" || wayOf(e.source) === way)) return e.index;
    return null;
  };
  return { event, paragraph };
}
