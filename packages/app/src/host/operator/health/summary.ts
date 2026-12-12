import type { Status } from "@ductura/ui";

/** How many parts work, were never checked, or fail; the three always add up to the total. */
export type PartCounts = { readonly working: number; readonly unchecked: number; readonly failing: number; readonly total: number };

export type CountKey = "working" | "unchecked" | "failing";

/** Counts the parts by their sign: "ok" works, "down" fails, anything else (unknown) is not checked, never working. */
export function countParts(statuses: readonly Status[]): PartCounts {
  const working = statuses.filter((s) => s === "ok").length;
  const failing = statuses.filter((s) => s === "down").length;
  return { working, failing, unchecked: statuses.length - working - failing, total: statuses.length };
}

/** Only when every part was checked and works may the summary say "all working"; no parts never means it. */
export const allWorking = (c: PartCounts): boolean => c.total > 0 && c.working === c.total;

/** The non-empty groups in the fixed order working, not checked, failing; the split bar and the sentence both read this. */
export function countGroups(c: PartCounts): { key: CountKey; count: number }[] {
  const all: { key: CountKey; count: number }[] = [
    { key: "working", count: c.working },
    { key: "unchecked", count: c.unchecked },
    { key: "failing", count: c.failing },
  ];
  return all.filter((g) => g.count > 0);
}
