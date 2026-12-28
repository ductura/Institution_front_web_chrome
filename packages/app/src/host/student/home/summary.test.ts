// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";

import { relativeDateTime } from "./format";
import { HOME_KEY, read, write } from "./stored";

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
