import type { Plan, RepairItem } from "./model";

/**
 * STE-LEK-2: which of Lekta's planned repairs the student accepts. An item is named by its rule (Lekta keeps one item
 * per rule); its kind is the Lekta fixer that makes it, so "accept all of the same kind" never invents a grouping of
 * its own. Nothing here decides what is wrong with the work: the items and their kinds are Lekta's output as planned.
 */
export type Chosen = ReadonlySet<string>;

/** Lekta's plan already holds only its default selection, so at first every planned item is accepted. */
export function allChosen(items: readonly RepairItem[]): Chosen {
  return new Set(items.map((i) => i.ruleId));
}

/** Accepts the item, or takes it back when it was accepted. */
export function toggle(chosen: Chosen, ruleId: string): Chosen {
  const next = new Set(chosen);
  if (next.has(ruleId)) next.delete(ruleId);
  else next.add(ruleId);
  return next;
}

/** The items Lekta makes with the same fixer as this one, this one included; none when the rule is not in the plan. */
export function sameKind(items: readonly RepairItem[], ruleId: string): RepairItem[] {
  const kind = items.find((i) => i.ruleId === ruleId)?.fixerId;
  return kind === undefined ? [] : items.filter((i) => i.fixerId === kind);
}

/** Accepts every item of the same kind as this one; the others stay as they were. */
export function acceptKind(chosen: Chosen, items: readonly RepairItem[], ruleId: string): Chosen {
  const next = new Set(chosen);
  for (const i of sameKind(items, ruleId)) next.add(i.ruleId);
  return next;
}

export type Kind = { fixerId: string; ruleIds: string[]; open: number };

/**
 * The kinds that hold more than one item, in the plan's order, with how many of them are not yet accepted. Only there
 * does "accept all of the same kind" do more than accepting the one item.
 */
export function kindsOf(items: readonly RepairItem[], chosen: Chosen): Kind[] {
  const byFixer = new Map<string, string[]>();
  for (const i of items) byFixer.set(i.fixerId, [...(byFixer.get(i.fixerId) ?? []), i.ruleId]);
  return [...byFixer]
    .filter(([, ruleIds]) => ruleIds.length > 1)
    .map(([fixerId, ruleIds]) => ({ fixerId, ruleIds, open: ruleIds.filter((r) => !chosen.has(r)).length }));
}

/** The plan Lekta applies: only the accepted items, in the plan's order; the score before stays the plan's. */
export function chosenPlan(plan: Plan, chosen: Chosen): Plan {
  return { ...plan, items: plan.items.filter((i) => chosen.has(i.ruleId)) };
}
