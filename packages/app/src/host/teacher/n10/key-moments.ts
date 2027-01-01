// 3-R09, 3-R10: the few places of the record shown first. Only what the summary and its details already state: nothing new is
// recorded, nothing is weighed or judged, and the same work gives the same five for the teacher and for the student.
import type { ProcessSummaryV1 } from "../../../../../../src/client/process-summary";
import { inPeriod, type Period } from "../work-overview/period";
import { momentsOf, type Moment } from "../work-origin/moments";
import type { SummaryDetails } from "./model";

export const KEY_MOMENTS = 5;

export type KeyMoment = Exclude<Moment, { kind: "note" }> | { readonly kind: "start"; readonly at: string; readonly session: number }
  | { readonly kind: "end"; readonly at: string; readonly session: number };

/**
 * In this order until five are taken: the start of writing, the largest paste, the first text from the assistant, the first
 * import, the first gap, the end of writing, then further pastes by size and whatever else there is. Shown by time.
 */
export function keyMomentsOf(summary: ProcessSummaryV1, details: SummaryDetails | null, period: Period | null = null): readonly KeyMoment[] {
  const events = momentsOf(summary, details).filter((m): m is Exclude<Moment, { kind: "note" }> => m.kind !== "note" && inPeriod(period, m.at));
  const pastes = events.filter((m) => m.kind === "paste").sort((a, b) => b.characters - a.characters);
  const first = (kind: Moment["kind"]) => events.find((m) => m.kind === kind);
  const { items } = summary.sessions;
  // A period starts and ends with its own sessions, under the numbers they have in the whole work.
  const from = period?.first ?? 0, to = period?.last ?? items.length - 1;
  const start: KeyMoment | undefined = items[from] && { kind: "start", at: items[from].from, session: from + 1 };
  const end: KeyMoment | undefined = items[to] && { kind: "end", at: items[to].to, session: to + 1 };
  const wanted = [start, pastes[0], first("assistant"), first("import"), first("gap"), end, ...pastes.slice(1), ...events];
  const taken = [...new Set(wanted.filter((m): m is KeyMoment => m !== undefined))].slice(0, KEY_MOMENTS);
  return taken.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}
