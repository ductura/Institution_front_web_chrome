import type { ReplayPlayer } from "@/client/replay-record/replay-player";
import { follows, reportsOf, statesOf } from "./narrowing";

type Player = Extract<ReplayPlayer, { ok: true }>;

// The caller supplies the displayed player and the exact paragraph text on
// its sheet. No independent history or source list from another submission.
// Return positions on the existing slider, never elapsed or estimated times.
export function paragraphMoments(player: Player, id: string, text: string, at: number) {
  if (player.end !== "complete" || !id || !text || !Number.isSafeInteger(at) || at < 1 || at > player.total) return null;
  let from = 1;
  let to = player.total;
  for (const entry of player.entries) {
    if (entry.entry !== "gap") continue;
    if (entry.beforeIndex <= at) from = Math.max(from, entry.beforeIndex);
    else to = Math.min(to, entry.beforeIndex - 1);
  }
  const changes = player.entries.flatMap(entry => entry.entry === "change" ? [entry.change] : []);
  for (const report of reportsOf(changes)) {
    if (report.last < at) from = Math.max(from, report.last + 1);
    else if (report.before > at) to = Math.min(to, report.before - 1);
    else return null;
  }
  const states = statesOf(player.paragraphHistory(id), to).filter(state => state.index >= from);
  const position = states.findLastIndex(state => state.index <= at);
  const current = states[position];
  if (!current || current.after !== text) return null;

  // Removing the paragraph and later reusing its id is not a continuous
  // revision of the text. Do not join the two lifetimes at the empty string.
  let left = position;
  let right = position;
  while (left > 0 && states[left]!.before && follows(states[left - 1], states[left]!)) left--;
  while (right + 1 < states.length && states[right + 1]!.after && follows(states[right], states[right + 1]!)) right++;
  from = states[left]!.index;
  to = Math.min(to, (states[right + 1]?.index ?? (to + 1)) - 1);

  // Count a change once even if two citation counts change (e.g. a locator).
  // Ambiguous and nested locations cannot identify a top-level paragraph.
  const citations = changes.filter(c => c.index >= from && c.index <= to &&
    c.citationChanges?.some(item => item.blockId === id && item.paragraphId === id && item.beforeCount !== item.afterCount))
    .map(c => c.index);
  const revisions = states.slice(left + 1, right + 1).map(state => state.index);
  const point = (index: number) => ({ index: states[index]!.index, text: states[index]!.after });
  return { citations, revisions, current: point(position),
    previous: left < position ? point(position - 1) : null,
    next: right > position ? point(position + 1) : null };
}
