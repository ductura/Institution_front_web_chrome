import type { ReplayPlayerEntry } from "@/client/replay-record/replay-player";
import type { SessionSpan } from "./model";
import type { Submissions } from "./submissions";

export type PracticeMoment = { readonly id: string; readonly step: number; readonly kind: "session" | "paste" | "submission" };

/**
 * Inputs use the displayed player's numbering throughout. The caller supplies only
 * the revealed part of the current selection, without its pre-play baseline.
 * A submission is a point already located by submissionSteps and shownOf. Neither
 * its map value nor the order of the available history tells us which attempt it was.
 */
export function practiceMoments(
  player: { entries: readonly ReplayPlayerEntry[]; end: "complete" | "stopped" },
  spans: readonly SessionSpan[], sent: Submissions, steps: readonly number[],
): PracticeMoment[] {
  if (player.end !== "complete" || !steps.length) return [];
  const visible = new Set(steps);
  for (const entry of player.entries) if (entry.entry === "gap") visible.delete(entry.beforeIndex);

  // The same recorded event can span several steps. A break can restart the sequence.
  // Keep the precise submission step when it coincides with another example.
  const events = new Map<string, { step: number; paste: boolean }>();
  for (const entry of player.entries) {
    if (entry.entry !== "change") continue;
    const { index, segment, sequence, source } = entry.change;
    if (!visible.has(index)) continue;
    const key = sequence === undefined ? `step:${index}` : `event:${segment}:${sequence}`;
    if (!events.has(key) || sent.has(index)) events.set(key, { step: index, paste: source === "paste" });
  }

  // A small selection in record order. Sample one other change per session,
  // up to two sessions, and up to five pastes. Never rank by duration or size.
  const moments: PracticeMoment[] = [];
  let pastes = 0, sessions = 0, span = 0;
  for (const [key, { step, paste }] of events) {
    let kind: PracticeMoment["kind"];
    if (sent.has(step)) kind = "submission";
    else if (paste) {
      if (pastes >= 5) continue;
      pastes++;
      kind = "paste";
    } else {
      if (sessions >= 2) continue;
      while (span < spans.length && spans[span]!.last < step) span++;
      if (span >= spans.length || spans[span]!.first > step) continue;
      span++;
      sessions++;
      kind = "session";
    }
    moments.push({ id: `${kind}:${key}:${step}`, step, kind });
  }
  return moments;
}
