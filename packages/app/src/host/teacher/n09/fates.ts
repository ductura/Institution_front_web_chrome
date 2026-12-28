// The two replays of R-54 in "Što se reproducira": only the changes whose text stands in the finished work, and only those
// that left nothing in it. Deletions and formatting brought no text, so they are in neither.
import type { ReplayPlayer } from "@/client/replay-record/replay-player";
import type { ScopeChoice } from "./PartDialogs";
import { fateMessages as t } from "./fates.messages.hr";
import { changesWith, lineageOf } from "./text-lineage";
import type { Portion } from "./portions";
import type { Histories } from "./video";

export type FateScope = ScopeChoice & { steps: readonly number[] };

type Evidence = Pick<Extract<ReplayPlayer, { ok: true }>, "entries" | "end">;

/** Check the record before grouping steps for display. A client report need not leave a gap in paragraph history. */
function canTraceFates(record: Evidence): boolean {
  return record.end === "complete" && !record.entries.some((e) => e.entry === "gap" || e.change.stepsNotReceived);
}

/** None when nothing was discarded: the whole work already shows it all. */
export function fateScopes(histories: Histories, total: number, record: Evidence): readonly FateScope[] {
  if (!canTraceFates(record)) return [];
  const lineage = lineageOf(histories, total);
  if (lineage.missing === null) return [];
  const [kept, discarded] = [changesWith(lineage, "kept"), changesWith(lineage, "discarded")];
  if (discarded.length === 0) return [];
  const removed: FateScope = { value: "f:discarded", label: t.discarded, note: t.count(discarded.length), icon: "delete", steps: discarded };
  if (kept.length === 0) return [removed];
  return [
    { value: "f:kept", label: t.kept, note: t.count(kept.length), icon: "add", steps: kept },
    removed,
  ];
}

/** A fate choice includes one starting state before the actual changes. Other choices are independent of text origins. */
export function currentPortion(selected: Portion | null, scopes: readonly FateScope[]): Portion | null {
  if (!selected?.value.startsWith("f:")) return selected;
  const current = scopes.find((scope) => scope.value === selected.value);
  if (!current || selected.steps.length !== current.steps.length + 1) return null;
  if (selected.baseline !== current.steps[0]! - 1 || selected.steps[0] !== selected.baseline) return null;
  return current.steps.every((step, i) => selected.steps[i + 1] === step) ? selected : null;
}
