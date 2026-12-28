import { describe, expect, it } from "vitest";

import { dueOf } from "./due";
import { workHeadHr as t } from "./work-head.messages.hr";

const read = (dueAt: string | null) => ({ kind: "available", view: { dueAt } });

describe("dueOf", () => {
  it("counts by the day in Zagreb, also late in the evening", () => {
    // 23:30 on 24 December in Zagreb; the work is due on 14 January at 23:59.
    const due = dueOf(read("2027-01-14T22:59:00.000Z"), new Date("2026-12-24T22:30:00.000Z"));
    expect(due).toEqual({ days: 21, when: "14. siječnja u 23:59" });
  });

  it("is null without a date, after it and while the task is not read", () => {
    const now = new Date("2026-12-24T10:00:00.000Z");
    expect(dueOf(null, now)).toBeNull();
    expect(dueOf(read(null), now)).toBeNull();
    expect(dueOf(read("2026-12-24T09:00:00.000Z"), now)).toBeNull();
    expect(dueOf({ kind: "unavailable" }, now)).toBeNull();
  });

  it("says the number of days in Croatian", () => {
    expect([0, 1, 2, 11, 21].map(t.daysLeft)).toEqual(["Predaja je danas", "1 dan do predaje", "2 dana do predaje", "11 dana do predaje", "21 dan do predaje"]);
  });
});
