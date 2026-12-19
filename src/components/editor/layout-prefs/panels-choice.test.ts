import { describe, expect, it } from "vitest";

import { applyPanelsChoice, PANELS_KEY, readPanelsChoice } from "./panels-choice";
import { DEFAULT_PREFERENCES, partOrder, visibleGroups } from "./preferences";

const store = (value: unknown) => ({ getItem: (key: string) => (key === PANELS_KEY ? (typeof value === "string" ? value : JSON.stringify(value)) : null) });
const layout = { left: ["thread", "bogus", "figures", "thread"], right: ["review", "sources"] };
const stored = { desktop: { active: 1, 0: { left: [], right: ["work"] }, 1: layout }, mobile: { active: 0, 0: { left: ["stash"], right: ["work"] } } };

describe("readPanelsChoice", () => {
  it("is null without a stored choice or with a damaged one", () => {
    expect(readPanelsChoice(false, store(null))).toBeNull();
    expect(readPanelsChoice(false, { getItem: () => null })).toBeNull();
    expect(readPanelsChoice(false, store("{nope") )).toBeNull();
  });
  it("reads the active layout of the device, dropping unknown and repeated ids", () => {
    expect(readPanelsChoice(false, store(stored))).toEqual({ left: ["thread", "figures"], right: ["review", "sources"] });
    expect(readPanelsChoice(true, store(stored))).toEqual({ left: ["stash"], right: ["work"] });
  });
});

describe("applyPanelsChoice", () => {
  it("changes nothing without a choice", () => {
    expect(applyPanelsChoice(DEFAULT_PREFERENCES, null)).toBe(DEFAULT_PREFERENCES);
  });
  it("shows only the chosen left parts, in the chosen order", () => {
    const next = applyPanelsChoice(DEFAULT_PREFERENCES, { left: ["thread", "figures"], right: ["work"] });
    expect(partOrder(next.left).filter((part) => !next.left.hideParts?.includes(part))).toEqual(["thread", "figures"]);
    expect(next.left.hideParts).toEqual(["stash", "progress", "deadlines"]);
  });
  it("shows the chosen right groups in order and never hides the Mentor group", () => {
    const next = applyPanelsChoice(DEFAULT_PREFERENCES, { left: [], right: ["review", "sources"] });
    expect(visibleGroups(next.right)).toEqual(["work", "review", "sources"]);
    expect(visibleGroups(next.right)).toContain("work");
    expect(visibleGroups(next.right)).not.toContain("assistant");
  });
});
