import { describe, expect, it } from "vitest";

import { formatDate, formatDateTime, formatTime, weekOf } from "@ductura/ui";

import { oneDot } from "../../../i18n/date-dot";
import { DEFAULT_REGION, formatDeadline, regionOf, spacedDate, zoneLabel, zoneName, type Region } from "./region";

// 21. 11. 2026., 14:05 in Zagreb (13:05 UTC).
const AFTERNOON = "2026-11-21T13:05:00Z";
// A deadline at 23:59 in Zagreb: already the next day in Istanbul, still the same day in London.
const DEADLINE = "2026-11-21T22:59:00Z";

const region = (change: Partial<Region>): Region => ({ ...DEFAULT_REGION, ...change });

describe("oblik datuma bez osobnih postavki (izvoz i evidencija)", () => {
  it("ispis bez opcija ostaje isti kao prije", () => {
    expect(formatDateTime(AFTERNOON, "hr")).toBe("21. studenoga 2026. u 14:05");
    expect(formatDateTime(AFTERNOON, "en")).toBe("21 November 2026 at 14:05");
    expect(formatDate(AFTERNOON, "hr")).toBe("21. studenoga 2026.");
    expect(formatTime(AFTERNOON)).toBe("14:05");
  });
});

describe("oblici datuma i vremena", () => {
  it("tri oblika datuma na hrvatskom i engleskom", () => {
    expect(formatDate(AFTERNOON, "hr", { dateFormat: "dd.mm.yyyy" })).toBe("21.11.2026.");
    expect(formatDate(AFTERNOON, "en", { dateFormat: "dd.mm.yyyy" })).toBe("21.11.2026");
    expect(formatDate(AFTERNOON, "hr", { dateFormat: "yyyy-mm-dd" })).toBe("2026-11-21");
    expect(formatDate(AFTERNOON, "en", { dateFormat: "yyyy-mm-dd" })).toBe("2026-11-21");
    expect(formatDate(AFTERNOON, "en", { dateFormat: "d.month.yyyy" })).toBe("21 November 2026");
  });

  it("12 sati na oba jezika, ponoć i podne", () => {
    expect(formatDateTime(AFTERNOON, "hr", { timeFormat: "12h", dateFormat: "dd.mm.yyyy" })).toBe("21.11.2026. u 2:05 poslije podne");
    expect(formatDateTime(AFTERNOON, "en", { timeFormat: "12h", dateFormat: "dd.mm.yyyy" })).toBe("21.11.2026 at 2:05 PM");
    expect(formatTime("2026-11-21T23:00:00Z", { timeFormat: "12h", locale: "en" })).toBe("12:00 AM");
    expect(formatTime("2026-11-21T11:00:00Z", { timeFormat: "12h", locale: "hr" })).toBe("12:00 poslije podne");
  });

  it("zona mijenja sat; nepoznata zona čita se kao Zagreb", () => {
    expect(formatTime(AFTERNOON, { timeZone: "Europe/London" })).toBe("13:05");
    expect(formatTime(AFTERNOON, { timeZone: "Mars/Olympus" })).toBe("14:05");
  });

  it("jedna točka nakon godine u svakom obliku", () => {
    expect(oneDot(`Rok je ${formatDate(AFTERNOON, "hr", { dateFormat: "dd.mm.yyyy" })}.`)).toBe("Rok je 21.11.2026.");
    expect(oneDot(`Rok je ${formatDate(AFTERNOON, "hr")}.`)).toBe("Rok je 21. studenoga 2026.");
    expect(oneDot(`Rok je ${formatDate(AFTERNOON, "hr", { dateFormat: "yyyy-mm-dd" })}.`)).toBe("Rok je 2026-11-21.");
  });
});

describe("rok i zona ustanove", () => {
  it("u zoni ustanove rok se piše jednom", () => {
    expect(formatDeadline(DEADLINE, "hr", DEFAULT_REGION)).toBe("21.11.2026. u 23:59");
  });

  it("rok ne mijenja dan zbog zone: dan ustanove uvijek stoji uz rok", () => {
    const istanbul = formatDeadline(DEADLINE, "hr", region({ timeZone: "Europe/Istanbul" }));
    expect(istanbul).toBe("22.11.2026. u 01:59 (Zagreb: 21.11.2026. u 23:59)");
    const london = formatDeadline(DEADLINE, "en", region({ timeZone: "Europe/London", dateFormat: "d.month.yyyy", timeFormat: "12h" }));
    expect(london).toBe("21 November 2026 at 10:59 PM (Zagreb: 21 November 2026 at 11:59 PM)");
  });

  it("neispravan rok ostaje prazan", () => {
    expect(formatDeadline("nije datum", "hr", region({ timeZone: "UTC" }))).toBe("");
  });
});

describe("osobne vrijednosti", () => {
  it("vrijednost izvan ugovora pada na zadanu", () => {
    expect(regionOf({ timeZone: "America/New_York", dateFormat: 3, timeFormat: "12h", weekStart: "friday" }))
      .toEqual({ ...DEFAULT_REGION, timeFormat: "12h" });
  });

  it("ime zone je grad", () => {
    expect(zoneName("Europe/Zagreb")).toBe("Zagreb");
    expect(zoneName("UTC")).toBe("UTC");
  });

  it("grad zone na jeziku sučelja", () => {
    expect(zoneLabel("Europe/Vienna", "hr")).toBe("Beč");
    expect(zoneLabel("Europe/Vienna", "en")).toBe("Vienna");
    expect(zoneLabel("Europe/London", "hr")).toBe("London");
  });

  it("tjedan od ponedjeljka ili od nedjelje", () => {
    // 21. 11. 2026. is a Saturday.
    const monday = weekOf(AFTERNOON, "monday");
    const sunday = weekOf(AFTERNOON, "sunday");
    const day = (d: Date | undefined) => (d === undefined ? "" : formatDate(d, "hr", { timeZone: "UTC", dateFormat: "dd.mm.yyyy" }));
    expect([day(monday?.first), day(monday?.last)]).toEqual(["16.11.2026.", "22.11.2026."]);
    expect([day(sunday?.first), day(sunday?.last)]).toEqual(["15.11.2026.", "21.11.2026."]);
  });
});

describe("spacedDate", () => {
  it("writes the default format as running text does, with a time kept", () => {
    expect(spacedDate("09.12.2026.")).toBe("9. 12. 2026.");
    expect(spacedDate("18.12.2026. u 00:00")).toBe("18. 12. 2026. u 00:00");
  });

  it("leaves a format the person chose instead", () => {
    expect(spacedDate("2026-12-09")).toBe("2026-12-09");
    expect(spacedDate("9. prosinca 2026.")).toBe("9. prosinca 2026.");
  });
});
