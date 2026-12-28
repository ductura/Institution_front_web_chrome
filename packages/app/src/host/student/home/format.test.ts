// DIZ S-02 (A6): an unreadable instant is left out, never shown as the raw ISO text.
import { describe, expect, it } from "vitest";

import { leafDate, pastDateTime, protoDateTime, rowClock, shortDate, shortDateTime, todayLine, weekdayOf, wholeNumber } from "./format";

describe("protoDateTime", () => {
  it("formats a real instant in Zagreb time", () => {
    expect(protoDateTime("2026-11-30T22:59:00.000Z")).toBe("30. studenoga 2026. u 23:59");
  });
  it("gives nothing for an unreadable instant, not the raw text", () => {
    expect(protoDateTime("not-a-date")).toBe("");
  });
});

describe("shortDateTime and shortDate", () => {
  it("write the Zagreb day without a year, and the time", () => {
    expect(shortDateTime("2026-12-05T13:25:00.000Z")).toBe("5. 12. u 14:25");
    expect(shortDate("2026-12-03T10:00:00.000Z")).toBe("3. 12.");
    expect(shortDateTime("2026-11-30T22:59:00.000Z")).toBe("30. 11. u 23:59");
  });
  it("give nothing for an unreadable instant", () => {
    expect(shortDateTime("not-a-date")).toBe("");
    expect(shortDate("not-a-date")).toBe("");
  });
});

describe("leafDate", () => {
  it("gives the Zagreb day and month, so a late-evening UTC instant lands on the next day", () => {
    expect(leafDate("2026-12-05T13:25:00.000Z")).toEqual({ day: "5", month: 12 });
    expect(leafDate("2026-12-31T23:30:00.000Z")).toEqual({ day: "1", month: 1 });
  });
  it("gives nothing for an unreadable instant", () => {
    expect(leafDate("not-a-date")).toBeNull();
  });
});

// The row's time with its day word, and today's date (Zagreb time).
describe("rowClock and todayLine", () => {
  const now = Date.parse("2026-12-13T11:00:00.000Z"); // Sunday, 12:00 in Zagreb
  it("says the time and the nearest day word", () => {
    expect(rowClock("2026-12-13T22:59:00.000Z", now)).toEqual({ time: "23:59", day: "Danas" });
    expect(rowClock("2026-12-14T15:00:00.000Z", now)).toEqual({ time: "16:00", day: "Sutra" });
    expect(rowClock("2026-12-16T22:59:00.000Z", now)).toEqual({ time: "23:59", day: "Sri" });
    expect(rowClock("2026-12-25T10:00:00.000Z", now)).toEqual({ time: "11:00", day: "25. 12." });
    expect(rowClock("2026-12-12T22:59:00.000Z", now)).toEqual({ time: "23:59", day: "Prošao" });
    expect(rowClock("not-a-date", now)).toBeNull();
  });
  it("todayLine says the Zagreb weekday and date, past UTC midnight too", () => {
    expect(todayLine(now)).toBe("Nedjelja, 13. prosinca 2026.");
    expect(todayLine(Date.parse("2026-12-13T23:30:00Z"))).toBe("Ponedjeljak, 14. prosinca 2026.");
  });
});

describe("the chosen task's times", () => {
  const now = Date.parse("2026-12-13T11:00:00.000Z");
  it("says a past moment as a person does", () => {
    expect(pastDateTime("2026-12-12T23:30:00.000Z", now)).toBe("danas u 00:30");
    expect(pastDateTime("2026-12-12T20:14:00.000Z", now)).toBe("jučer u 21:14");
    expect(pastDateTime("2026-12-10T13:02:00.000Z", now)).toBe("10. 12. u 14:02");
    expect(pastDateTime("not-a-date", now)).toBe("");
  });
  it("names the weekday of the Zagreb day", () => {
    expect(weekdayOf("2026-12-13T22:59:00.000Z")).toEqual({ short: "ned", full: "nedjelja" });
    expect(weekdayOf("2026-12-13T23:30:00.000Z")).toEqual({ short: "pon", full: "ponedjeljak" });
    expect(weekdayOf("")).toBeNull();
  });
  it("writes thousands as Croatian does", () => {
    expect([wholeNumber(0), wholeNumber(950), wholeNumber(1240), wholeNumber(12500)]).toEqual(["0", "950", "1.240", "12.500"]);
  });
});
