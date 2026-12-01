import { describe, expect, it } from "vitest";

import { DRAFT_PLAN_UNSAVED_KEY, forgetTabData } from "./tab-data";

describe("forgetTabData (F4-PM2-R15, D-118)", () => {
  it("removes the unsent draft plan and leaves other keys", () => {
    const kept = new Map([[DRAFT_PLAN_UNSAVED_KEY, "{}"], ["ductura.other", "1"]]);
    forgetTabData({ removeItem: (key) => void kept.delete(key) });
    expect([...kept.keys()]).toEqual(["ductura.other"]);
  });

  it("does nothing without storage or when storage refuses", () => {
    expect(() => forgetTabData(null)).not.toThrow();
    expect(() => forgetTabData({ removeItem: () => { throw new Error("SecurityError"); } })).not.toThrow();
  });
});
