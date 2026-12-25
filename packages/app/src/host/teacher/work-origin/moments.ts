// "Za razgovor": the places of the record worth opening together with the student, oldest first. Pure; facts the summary already
// states, without an order of weight.
import { zagrebEpochMs, zagrebWall } from "../../../../../../src/lib/i18n/zagreb";
import type { ProcessSummaryV1 } from "../../../../../../src/client/process-summary";
import { gapIds, keyEventIds, pasteIds } from "../../../../../../src/client/event-id";
import type { N10Note, SummaryDetails } from "../n10/model";

/** `event`: its permanent name, given while the lists still stand as the server sent them. */
export type Moment =
  | { readonly kind: "paste"; readonly at: string; readonly to: string; readonly characters: number; readonly session?: number | null; readonly event?: string }
  | { readonly kind: "import" | "assistant"; readonly at: string; readonly to: string; readonly session?: number | null; readonly event?: string }
  | { readonly kind: "gap"; readonly at: string; readonly session?: number | null; readonly event?: string }
  | { readonly kind: "note"; readonly at: string; readonly id: string; readonly text: string };

/** What the list cannot show: parts that were not read, and the pastes the record only counts. Never read as "there were none". */
export type Unlisted = { readonly details: boolean; readonly notes: boolean; readonly smaller: { readonly count: number; readonly below: number } | null };
export const unlistedOf = (summary: ProcessSummaryV1, details: SummaryDetails | null, notes: readonly N10Note[] | null | undefined): Unlisted => ({
  details: details === null, notes: notes === null || notes === undefined,
  smaller: summary.pastes.smallerCount > 0 ? { count: summary.pastes.smallerCount, below: summary.pastes.listedAboveCharacters } : null,
});

/** The number the session has under its column; null for a moment outside every session. */
const numberAt = (summary: ProcessSummaryV1, iso: string): number | null => {
  const at = Date.parse(iso);
  const i = summary.sessions.items.findIndex((s) => Date.parse(s.from) <= at && at <= Date.parse(s.to));
  return i < 0 ? null : i + 1;
};

export function momentsOf(summary: ProcessSummaryV1, details: SummaryDetails | null, notes: readonly N10Note[] = []): readonly Moment[] {
  const pastes = pasteIds(summary.pastes.listed), keyEvents = details?.keyEvents ?? [], keys = keyEventIds(keyEvents), gaps = gapIds(summary.gaps.items);
  const all: Moment[] = [
    ...summary.pastes.listed.map((p, i) => ({ kind: "paste" as const, at: p.at.from, to: p.at.to, characters: p.characters, event: pastes[i]! })),
    ...keyEvents.map((e, i) => ({ kind: e.kind === "import" ? "import" as const : "assistant" as const, at: e.at.from, to: e.at.to, event: keys[i]! })),
    ...summary.gaps.items.map((g, i) => ({ kind: "gap" as const, at: g.previousEndedAt, event: gaps[i]! })),
    ...notes.map((n) => ({ kind: "note" as const, at: n.createdAt, id: n.id, text: n.text })),
  ];
  return all.map((x) => (x.kind === "note" ? x : { ...x, session: numberAt(summary, x.at) })).sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

/** "2. 11." in Zagreb time. */
export function dayOf(iso: string): string {
  const ms = zagrebEpochMs(iso);
  if (ms === null) return "";
  const w = zagrebWall(ms);
  return `${w.day}. ${w.month}.`;
}
