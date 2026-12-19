// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";

import { counts, matchesFilter } from "./desk";
import { relativeDateTime } from "./format";
import { HOME_KEY, read, write } from "./stored";
import { weekSummary } from "./TasksDesk";

// Friday 4. 12. 2026 at 13:00 in Zagreb (UTC+1).
const NOW = Date.parse("2026-12-04T12:00:00Z");

describe("relativeDateTime (Daniel 4. 12., 2)", () => {
  it("says today, tomorrow and the weekday within the week, in Zagreb time", () => {
    expect(relativeDateTime("2026-12-04T22:30:00Z", NOW)).toBe("danas u 23:30");
    // 23:30 UTC is already Saturday in Zagreb.
    expect(relativeDateTime("2026-12-04T23:30:00Z", NOW)).toBe("sutra u 00:30");
    expect(relativeDateTime("2026-12-09T12:18:00Z", NOW)).toBe("u srijedu u 13:18");
    expect(relativeDateTime("2026-12-10T12:18:00Z", NOW)).toBe("u četvrtak u 13:18");
  });

  it("keeps the short date beyond the week, for a passed deadline, and nothing for an unreadable one", () => {
    expect(relativeDateTime("2026-12-11T12:18:00Z", NOW)).toBe("11. 12. u 13:18");
    expect(relativeDateTime("2026-12-03T12:18:00Z", NOW)).toBe("3. 12. u 13:18");
    expect(relativeDateTime("nije datum", NOW)).toBe("");
  });
});

describe("weekSummary (Daniel 4. 12., 1)", () => {
  const row = (dueAt: string, kind: "rad" | "predano" = "rad") => ({ kind, dueAt });

  it("counts the week's deadlines and names the nearest", () => {
    expect(weekSummary([row("2026-12-09T12:18:00Z"), row("2026-12-05T12:18:00Z"), row("2026-12-20T12:00:00Z")], NOW))
      .toBe("Ovaj tjedan imate 2 roka. Najbliži je sutra u 13:18.");
  });

  it("names the next deadline when the week is free, and says passed ones apart", () => {
    expect(weekSummary([row("2026-12-16T22:59:00Z"), row("2026-12-01T10:00:00Z")], NOW))
      .toBe("Ovaj tjedan nemate rokova. Sljedeći rok je 16. 12. u 23:59. Za 1 zadatak rok je već prošao.");
  });

  it("agrees with the „Ovaj tjedan” filter: a week with only passed deadlines counts zero in both (STU-TJEDAN-ISTI)", () => {
    const rows = [row("2026-11-27T22:59:00Z"), row("2026-11-27T22:59:00Z"), row("2026-12-18T22:59:00Z")];
    expect(weekSummary(rows, NOW)).toMatch(/^Ovaj tjedan nemate rokova\./);
    expect(counts(rows, NOW).week).toBe(0);
    expect(rows.filter((r) => matchesFilter(r, "week", NOW))).toHaveLength(0);
  });

  it("does not count a passed deadline whose work state is not known (DIZ-ZADACI-STATUS)", () => {
    expect(weekSummary([row("2026-12-16T22:59:00Z"), { kind: "zadatak" as const, dueAt: "2026-12-01T10:00:00Z", unknown: true as const }], NOW))
      .toBe("Ovaj tjedan nemate rokova. Sljedeći rok je 16. 12. u 23:59.");
  });

  it("says nothing when nothing is open", () => {
    expect(weekSummary([row("2026-12-09T12:18:00Z", "predano")], NOW)).toBeNull();
    expect(weekSummary([], NOW)).toBeNull();
  });
});

describe("the home's stored choices (Daniel 4. 12., 4 and 10)", () => {
  afterEach(() => localStorage.clear());

  it("keeps them together under one key", () => {
    write("filter", "week");
    write("intro", "done");
    expect(JSON.parse(localStorage.getItem(HOME_KEY) ?? "{}")).toEqual({ filter: "week", intro: "done" });
    expect(read()).toEqual({ filter: "week", intro: "done" });
  });

  it("reads a broken or foreign value as nothing saved", () => {
    localStorage.setItem(HOME_KEY, "{nije json");
    expect(read()).toEqual({});
    localStorage.setItem(HOME_KEY, "[1, 2]");
    expect(read()).toEqual({});
  });
});
