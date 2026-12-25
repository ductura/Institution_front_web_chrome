import { expect, it } from "vitest";

import type { Entry } from "../../shared/practice-journal/read";
import { runningHours } from "./hours";

const entry = (entryId: string, date: string, hours: Entry["hours"], correctsEntryId: string | null = null): Entry =>
  ({ entryId, date, hours, text: "Ogledni zapis.", correctsEntryId, createdAt: date + "T10:00:00Z" });

it("adds the hours up by day, whatever the order of the entries, and leaves out what a correction replaced", () => {
  const { byDay, total } = runningHours([entry("c", "2026-04-03", 4), entry("a", "2026-04-01", 2), entry("b", "2026-04-01", 1.5), entry("d", "2026-04-02", 3, "a")]);
  expect([...byDay]).toEqual([["2026-04-01", 1.5], ["2026-04-02", 4.5], ["2026-04-03", 8.5]]);
  expect(total).toBe(8.5);
  expect(runningHours([]).total).toBe(0);
});
