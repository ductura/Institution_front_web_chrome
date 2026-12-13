// DIZ S-02 (A6): an unreadable instant is left out, never shown as the raw ISO text.
import { describe, expect, it } from "vitest";

import { heroDay, leafDate, protoDateTime, rowClock, shortDate, shortDateTime, todayLine } from "./format";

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

// DIZ-ZADACI-SREDINA: the row's time with its day word, and the hero's day over its big clock (Zagreb time).
describe("rowClock and heroDay", () => {
  const now = Date.parse("2026-12-13T11:00:00.000Z"); // Sunday, 12:00 in Zagreb
  it("says the time and the nearest day word", () => {
    expect(rowClock("2026-12-13T22:59:00.000Z", now)).toEqual({ time: "23:59", day: "Danas" });
    expect(rowClock("2026-12-14T15:00:00.000Z", now)).toEqual({ time: "16:00", day: "Sutra" });
    expect(rowClock("2026-12-16T22:59:00.000Z", now)).toEqual({ time: "23:59", day: "Sri" });
    expect(rowClock("2026-12-25T10:00:00.000Z", now)).toEqual({ time: "11:00", day: "25. 12." });
    expect(rowClock("2026-12-12T22:59:00.000Z", now)).toEqual({ time: "23:59", day: "Prošao" });
    expect(rowClock("not-a-date", now)).toBeNull();
  });
  it("names the hero's day with the month in words", () => {
    expect(heroDay("2026-12-13T22:59:00.000Z", now)).toBe("Danas, 13. prosinca");
    expect(heroDay("2026-12-14T15:00:00.000Z", now)).toBe("Sutra, 14. prosinca");
    expect(heroDay("2026-12-16T22:59:00.000Z", now)).toBe("Sri, 16. prosinca");
    expect(heroDay("not-a-date", now)).toBe("");
  });

  it("todayLine says the Zagreb weekday and date, past UTC midnight too", () => {
    expect(todayLine(now)).toBe("Nedjelja, 13. prosinca 2026.");
    expect(todayLine(Date.parse("2026-12-13T23:30:00Z"))).toBe("Ponedjeljak, 14. prosinca 2026.");
  });
});
