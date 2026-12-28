// "Za razgovor": the places of the record worth opening together with the student, oldest first. Pure; facts the summary already
// states, without an order of weight.
import { zagrebEpochMs, zagrebWall } from "../../../../../../src/lib/i18n/zagreb";
import type { ProcessSummaryV1 } from "../../../../../../src/client/process-summary";
import { inOrder, stepsNotReceivedLine, stepsNotReceivedOf } from "../../../../../../src/components/summary/steps-not-received";
import { at as momentAt, type N10Note, type SummaryDetails } from "../n10/model";
import { originMessages } from "./messages.hr";

export type Moment =
  | { readonly kind: "paste"; readonly at: string; readonly to: string; readonly characters: number; readonly session?: number | null }
  | { readonly kind: "import" | "assistant"; readonly at: string; readonly to: string; readonly session?: number | null }
  | { readonly kind: "gap"; readonly at: string; readonly session?: number | null; readonly line?: string }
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
  const all: Moment[] = [
    ...summary.pastes.listed.map((p) => ({ kind: "paste" as const, at: p.at.from, to: p.at.to, characters: p.characters })),
    ...(details?.keyEvents ?? []).map((e) => ({ kind: e.kind === "import" ? "import" as const : "assistant" as const, at: e.at.from, to: e.at.to })),
    ...summary.gaps.items.map((g) => ({ kind: "gap" as const, at: inOrder(g.previousEndedAt, g.nextStartedAt) ? g.previousEndedAt : g.nextStartedAt })),
    ...stepsNotReceivedOf(summary).map((step) => ({
      kind: "gap" as const,
      at: step.previousEndedAt !== undefined && inOrder(step.previousEndedAt, step.nextStartedAt) ? step.previousEndedAt : step.nextStartedAt,
      line: `${stepsNotReceivedLine(step, momentAt)} ${originMessages.declared}`,
    })),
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
