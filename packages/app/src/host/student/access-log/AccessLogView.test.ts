// @vitest-environment jsdom
// WEB-2113: the host's copy of the access log view draws the same text as
// src/components/student/access-log-view.test.ts expects of the shared one.
// Invented names and ids only.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { studentHostHr } from "../i18n/messages.hr";
import { AccessLogDays, AccessLogUnavailable, dayHeading, lastOpening, readerLabel, readerParts } from "./AccessLogView";
import { accessLogDaysOf, type AccessLogEntry } from "./days";

const a = studentHostHr.accessLog;
const entry = (over: Partial<AccessLogEntry> = {}): AccessLogEntry => ({
  id: "00000000-0000-4000-8000-000000000001", at: "2026-11-09T10:02:00.000Z", role: "mentor", surface: "live_view",
  reader: { givenName: "Nastavnik", familyName: "B" }, ...over,
});

describe("AccessLogView (host copy)", () => {
  it("heads a day with the Zagreb weekday and date, and names the reader with the role", () => {
    const [day] = accessLogDaysOf([entry()]);
    expect(dayHeading(day!)).toBe("Ponedjeljak, 9. studenoga 2026.");
    expect(readerParts(day!.entries[0]!)).toEqual(["Nastavnik B", "mentor"]);
    expect(readerParts({ ...day!.entries[0]!, reader: null })).toEqual(["Mentor"]);
    expect(renderToStaticMarkup(readerLabel(day!.entries[0]!))).not.toContain("·");
  });

  it("draws a row with its window, reader and surface, and the older link only when given", () => {
    const html = renderToStaticMarkup(createElement(AccessLogDays, { days: accessLogDaysOf([entry()]), olderHref: "/x?prije=1" }));
    expect(html).toContain("<span>Nastavnik B</span><span>mentor</span>")
    expect(html).not.toContain("·");
    expect(html).toContain(a.surfaces.live_view);
    expect(html).toContain(a.older);
    expect(renderToStaticMarkup(createElement(AccessLogDays, { days: accessLogDaysOf([entry()]), olderHref: null }))).not.toContain(a.older);
  });

  it("names the newest opening in one line, and nothing for an empty log", () => {
    const days = accessLogDaysOf([entry(), entry({ id: "00000000-0000-4000-8000-000000000002", at: "2026-11-08T10:02:00.000Z", reader: null })]);
    expect(lastOpening(days)).toBe(`Posljednje otvaranje: Nastavnik B, mentor, 9. studenoga 2026. u ${days[0]!.entries[0]!.from}.`);
    expect(lastOpening(days.slice(1))).toContain("Posljednje otvaranje: Mentor, 8. studenoga 2026.");
    expect(lastOpening([])).toBeNull();
  });

  it("says empty, no older openings and unavailable in their own words", () => {
    expect(renderToStaticMarkup(createElement(AccessLogDays, { days: [], olderHref: null }))).toContain(a.empty);
    const continued = renderToStaticMarkup(createElement(AccessLogDays, { days: [], olderHref: null, newestHref: "/x" }));
    expect(continued).toContain(a.noOlder);
    expect(continued).toContain(a.newest);
    const down = renderToStaticMarkup(createElement(AccessLogUnavailable, { onRetry: () => undefined }));
    expect(down).toContain(a.unavailable);
    expect(down).toContain(a.retry);
    expect(down).toContain('role="alert"');
    // A button that reads again, not a link to the address the page is already at.
    expect(down).toMatch(new RegExp(`<button[^>]*>${a.retry}`));
    expect(down).not.toContain("href=");
  });
});

it("identifies each repeated hour even on separate pages, including the latest opening", () => {
  for (const [at, season] of [["2028-10-29T00:10:00.000Z", "ljetno"], ["2028-10-29T01:10:00.000Z", "zimsko"]] as const) {
    const days = accessLogDaysOf([entry({ at })]);
    expect(lastOpening(days)).toContain(`02:10 ${season}.`);
    const markup = renderToStaticMarkup(createElement(AccessLogDays, { days, olderHref: null }));
    expect(markup).toContain(`dateTime="${at}"`);
    const time = new DOMParser().parseFromString(markup, "text/html").querySelector("time");
    expect(time?.dateTime).toBe(at);
    expect(time?.textContent).toBe(`02:10–02:15 ${season}`);
  }
});
