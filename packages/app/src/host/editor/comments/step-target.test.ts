import { describe, expect, it } from "vitest";

import { stepTarget } from "./step-target";

const cards = [
  { id: "a", resolved: false },
  { id: "b", resolved: true },
  { id: "c", resolved: false },
];

describe("stepTarget", () => {
  it("skips filtered cards and wraps around in either direction", () => {
    expect(stepTarget(cards, "a", 1, "open")?.id).toBe("c");
    expect(stepTarget(cards, "a", -1, "open")?.id).toBe("c");
    expect(stepTarget(cards, "c", 1, "open")?.id).toBe("a");
    expect(stepTarget(cards, "c", -1, "open")?.id).toBe("a");
  });

  it("starts at the appropriate end when changing filters hides the cursor", () => {
    expect(stepTarget(cards, "b", 1, "open")?.id).toBe("a");
    expect(stepTarget(cards, "b", -1, "open")?.id).toBe("c");
    expect(stepTarget(cards, "a", 1, "solved")?.id).toBe("b");
    expect(stepTarget(cards.slice(0, 1), null, 1, "solved")).toBeUndefined();
  });

  it("keeps the existing order outside Mentor and with the all filter", () => {
    expect(stepTarget(cards, "a", 1)?.id).toBe("b");
    expect(stepTarget(cards, "c", -1, "all")?.id).toBe("b");
    expect(stepTarget([], null, 1)).toBeUndefined();
  });
});
