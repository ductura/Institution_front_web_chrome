import { describe, expect, it } from "vitest";

import { popravakMessages } from "./messages.hr";
import type { Plan, RepairItem } from "./model";
import { acceptKind, allChosen, chosenPlan, kindsOf, sameKind, toggle } from "./selection";

const item = (ruleId: string, fixerId: string): RepairItem => ({ ruleId, fixerId, label: ruleId, params: {} });
const items = [
  item("page-number-start", "page-numbering-fixer"),
  item("margins", "margins-fixer"),
  item("page-number-scheme", "page-numbering-fixer"),
  item("font", "font-fixer"),
];
const plan: Plan = { score: 60, items };

describe("popravak selection", () => {
  it("accepts every planned item at first, and toggles one at a time", () => {
    const all = allChosen(items);
    expect([...all]).toEqual(["page-number-start", "margins", "page-number-scheme", "font"]);
    const without = toggle(all, "margins");
    expect(without.has("margins")).toBe(false);
    expect(all.has("margins")).toBe(true);
    expect(toggle(without, "margins").has("margins")).toBe(true);
  });

  it("takes the kind from Lekta's fixer, and knows no kind for a rule outside the plan", () => {
    expect(sameKind(items, "page-number-scheme").map((i) => i.ruleId)).toEqual(["page-number-start", "page-number-scheme"]);
    expect(sameKind(items, "margins").map((i) => i.ruleId)).toEqual(["margins"]);
    expect(sameKind(items, "unknown")).toEqual([]);
  });

  it("accepts all of the same kind and leaves the other items as they were", () => {
    const none: ReadonlySet<string> = new Set();
    const next = acceptKind(none, items, "page-number-start");
    expect([...next].sort()).toEqual(["page-number-scheme", "page-number-start"]);
    expect(acceptKind(new Set(["font"]), items, "unknown")).toEqual(new Set(["font"]));
  });

  it("lists only kinds with more than one item, with how many are still open", () => {
    expect(kindsOf(items, new Set(["page-number-start"]))).toEqual([
      { fixerId: "page-numbering-fixer", ruleIds: ["page-number-start", "page-number-scheme"], open: 1 },
    ]);
    expect(kindsOf(items, allChosen(items))[0]?.open).toBe(0);
    expect(kindsOf([], new Set())).toEqual([]);
  });

  it("gives Lekta only the accepted items, in the plan's order, and keeps the score before", () => {
    const chosen = new Set(["font", "page-number-start"]);
    expect(chosenPlan(plan, chosen)).toEqual({ score: 60, items: [items[0], items[3]] });
    expect(chosenPlan(plan, new Set()).items).toEqual([]);
    expect(plan.items).toHaveLength(4);
  });

  it("has the Croatian text for accepting", () => {
    expect(popravakMessages.plan.acceptKind.replace("{count}", "2")).toBe("Prihvati sve iste vrste (2)");
    expect(popravakMessages.plan.chosen).toContain("{chosen}");
    expect(popravakMessages.plan.noneChosen.length).toBeGreaterThan(0);
  });
});
