// The exact change of the replay that a line of "Za razgovor" speaks of. The summary gives the minutes of the segment only, so
// the change is looked for in the verified record; without one certain answer there is none, never a guess.
import { parseEditSteps } from "@/domain/document/edit-step";
import type { EvidenceSegmentV2 } from "@/domain/forensics/evidence-segment-v2";
import type { ReplayPlayer, ReplayPlayerChange } from "@/client/replay-record/replay-player";

import { changeTexts } from "../n09/panel-model";
import { historiesOf } from "../n09/video";
import type { StoryAt } from "./paste-story";
import type { Span } from "./session-mix";

/** What a line knows of its event; `characters` as the server counts them, in code points. */
export type EventAt = { readonly kind: "paste" | "import" | "assistant"; readonly from: string; readonly to: string; readonly characters?: number };
/** The index of the change, or null when the record does not name exactly one; `story` says what followed it (R-3). */
export type ChangeAt = ((event: EventAt) => number | null) & { readonly story?: StoryAt };

type Player = Extract<ReplayPlayer, { ok: true }>;

/** Only an event with one plain text insertion has a count we can verify here.
 * Walk the very segments that produced this player. Keep only counts, never their payloads. */
function plainPastes(changes: readonly ReplayPlayerChange[], spans: readonly Span[], verified: readonly string[], texts: ReturnType<typeof changeTexts>) {
  if (verified.length !== spans.length) return null;
  const counts = new Map<number, number>();
  let cursor = 0;
  for (const [segment, payload] of verified.entries()) {
    const part = JSON.parse(payload) as EvidenceSegmentV2;
    if (part.observedStartedAt !== spans[segment]?.from || part.observedEndedAt !== spans[segment]?.to) return null;
    for (const event of part.events) {
      const first = changes[cursor];
      cursor += event.steps.length;
      if (event.source !== "paste" || event.steps.length !== 1 || first?.kind !== "insert") continue;
      if (first.index !== cursor || first.segment !== segment || first.sequence !== event.sequence || first.source !== event.source) return null;
      const parsed = parseEditSteps(part.captureContext.transactionFormat, event.steps);
      const step = parsed.ok ? parsed.steps[0] : null;
      if (step?.stepType !== "replace" || step.from !== step.to || step.structure || !step.slice) continue;
      const node = step.slice.content[0];
      if (step.slice.content.length !== 1 || node?.type !== "text" || !("text" in node) || typeof node.text !== "string") continue;
      if (node.text === texts.get(first.index)?.inserted) counts.set(first.index, [...node.text].length);
    }
  }
  return cursor === changes.length ? counts : null;
}

export function changeFinder(player: Pick<Player, "entries" | "paragraphHistory"> & Partial<Pick<Player, "end">>, segments: readonly Span[], verified?: readonly string[]): ChangeAt {
  const changes = player.entries.flatMap((e) => (e.entry === "change" ? [e.change] : []));
  const texts = changeTexts(historiesOf(changes, player.paragraphHistory));
  const counts = verified && player.end === "complete" && changes.length === player.entries.length
    ? plainPastes(changes, segments, verified, texts) : null;
  return ({ kind, from, to, characters }) => {
    // A replacement may share a prefix or suffix with the old text. Its visible delta
    // can rule out a match but cannot distinguish two events of the same source.
    const source = kind === "assistant" ? "ai-transfer" : kind;
    const matches = changes.filter((c) => (c.source as string) === source &&
      segments[c.segment]?.from === from && segments[c.segment]?.to === to);
    if (kind === "paste" && matches.length > 1 && counts && characters !== undefined) {
      if (!matches.every(c => counts.has(c.index))) return null;
      const exact = matches.filter(c => counts.get(c.index) === characters);
      return exact.length === 1 ? exact[0]!.index : null;
    }
    if (matches.length !== 1) return null;
    const { index } = matches[0]!;
    const inserted = texts.get(index)?.inserted;
    // The summary counts paste only (not drop), in Unicode code points without block separators.
    if (!inserted || (kind === "paste" && [...inserted].length !== characters)) return null;
    return index;
  };
}
