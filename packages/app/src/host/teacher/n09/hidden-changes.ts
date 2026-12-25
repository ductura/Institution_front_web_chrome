import type { ChangeGroup } from "./panel-model";

/** One filter in use: why it leaves a change out, and which changes it keeps. */
export type Condition = { reason: string; keeps: (group: ChangeGroup, index: number) => boolean };

/**
 * R-170: how many recorded changes the filters leave out, and why. It counts single changes, not the groups of the list.
 * Every condition is counted by itself, so its number does not depend on the order of the filters; one change can
 * therefore stand under several reasons, and the reasons need not add up to `hidden`.
 */
export function hiddenChanges(groups: readonly ChangeGroup[], conditions: readonly Condition[]) {
  const counts = conditions.map(() => 0);
  let total = 0, hidden = 0;
  for (const group of groups) {
    for (let index = group.first; index <= group.last; index++) {
      total++;
      let out = false;
      conditions.forEach((condition, i) => {
        if (condition.keeps(group, index)) return;
        counts[i]!++;
        out = true;
      });
      if (out) hidden++;
    }
  }
  return { total, shown: total - hidden, hidden, reasons: conditions.map((c, i) => ({ reason: c.reason, count: counts[i]! })) };
}
