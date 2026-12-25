// "Za razgovor": the places of the record worth opening together with the student, oldest first. Pure; facts the summary already
// states, without an order of weight.
import { zagrebEpochMs, zagrebWall } from "../../../../../../src/lib/i18n/zagreb";
import type { ProcessSummaryV1 } from "../../../../../../src/client/process-summary";
import type { N10Note, SummaryDetails } from "../n10/model";

export type Moment =
  | { readonly kind: "paste"; readonly at: string; readonly characters: number }
  | { readonly kind: "import" | "assistant" | "gap"; readonly at: string }
  | { readonly kind: "note"; readonly at: string; readonly id: string; readonly text: string };

export function momentsOf(summary: ProcessSummaryV1, details: SummaryDetails | null, notes: readonly N10Note[] = []): readonly Moment[] {
  const all: Moment[] = [
    ...summary.pastes.listed.map((p) => ({ kind: "paste" as const, at: p.at.from, characters: p.characters })),
    ...(details?.keyEvents ?? []).map((e) => ({ kind: e.kind === "import" ? "import" as const : "assistant" as const, at: e.at.from })),
    ...summary.gaps.items.map((g) => ({ kind: "gap" as const, at: g.previousEndedAt })),
    ...notes.map((n) => ({ kind: "note" as const, at: n.createdAt, id: n.id, text: n.text })),
  ];
  return all.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

/** "2. 11." in Zagreb time. */
export function dayOf(iso: string): string {
  const ms = zagrebEpochMs(iso);
  if (ms === null) return "";
  const w = zagrebWall(ms);
  return `${w.day}. ${w.month}.`;
}
