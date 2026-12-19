import { describe, expect, it } from "vitest";

import { menuFocusTarget } from "./chapter-menu-keys";

describe("chapter menu keys", () => {
  it("moves down and up among the actions and wraps", () => {
    expect(menuFocusTarget("ArrowDown", 0, 3)).toBe(1);
    expect(menuFocusTarget("ArrowDown", 2, 3)).toBe(0);
    expect(menuFocusTarget("ArrowUp", 0, 3)).toBe(2);
    expect(menuFocusTarget("ArrowUp", 2, 3)).toBe(1);
  });

  it("starts at an end when the focus is not on an action", () => {
    expect(menuFocusTarget("ArrowDown", -1, 3)).toBe(0);
    expect(menuFocusTarget("ArrowUp", -1, 3)).toBe(2);
  });

  it("goes to the first and the last with Home and End, and ignores other keys and an empty menu", () => {
    expect(menuFocusTarget("Home", 2, 4)).toBe(0);
    expect(menuFocusTarget("End", 0, 4)).toBe(3);
    expect(menuFocusTarget("a", 0, 4)).toBeNull();
    expect(menuFocusTarget("ArrowDown", 0, 0)).toBeNull();
  });
});
