import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { digestOf, glanceOf } from "../../../packages/app/src/host/teacher/work-digest/model";
import { gapsBanner } from "../../../packages/app/src/host/teacher/n06/model";
import { momentsOf } from "../../../packages/app/src/host/teacher/work-origin/moments";
import { declaredAt, isEmpty } from "../../../packages/app/src/host/teacher/n10/model";
import { DEFAULT_STAMP, zoneOffset, type Stamp } from "../../../packages/app/src/host/settings/region/region";
import { formatDateTime } from "../../../packages/ui/src/i18n/format";
import { importantPlaces } from "../../../packages/app/src/host/teacher/work/review/pg-model";
import { summaryAgrees, type ProcessSummaryV1 } from "../../client/process-summary";
import { zagrebOffset } from "../../lib/i18n/zagreb";
import { messagesHr } from "../../lib/i18n/messages.hr";
import { ProcessSummaryView } from "./ProcessSummaryView";
import { gapCount, observedGapMeta, readStepsNotReceived, stepsNotReceivedLine, zagrebPair } from "./steps-not-received";

const t = messagesHr.summary;

// Invented record: one session, no observed gap, two declared breaks.
const BASE: ProcessSummaryV1 = {
  summaryFormat: "ductus-process-summary-v1",
  sessions: { evidenceKind: "observed", breakAboveMinutes: 30, count: 1, items: [{ from: "2026-10-19T08:00:00.000Z", to: "2026-10-19T09:00:00.000Z" }] },
  pastes: { evidenceKind: "observed", listedAboveCharacters: 200, listed: [], smallerCount: 0 },
  gaps: { evidenceKind: "observed", items: [] },
  recordState: "has_gaps",
};
const ITEMS = [
  { previousEndedAt: "2026-10-19T08:10:00.000Z", nextStartedAt: "2026-10-19T08:20:00.000Z" },
  { nextStartedAt: "2026-10-19T08:40:00.000Z" },
];
const withField = (field: unknown, over: Partial<ProcessSummaryV1> = {}): ProcessSummaryV1 =>
  ({ ...BASE, ...over, stepsNotReceived: field }) as ProcessSummaryV1;
const SUMMARY = withField({ evidenceKind: "declared", items: ITEMS });

describe("stepsNotReceived of the summary", () => {
  it("counts as gaps and agrees only with has_gaps", () => {
    expect(gapCount(SUMMARY)).toBe(2);
    expect(summaryAgrees(SUMMARY)).toBe(true);
    expect(summaryAgrees(withField({ evidenceKind: "declared", items: ITEMS }, { recordState: "complete" }))).toBe(false);
    expect(summaryAgrees(withField({ evidenceKind: "declared", items: [] }))).toBe(false);
    expect(summaryAgrees({ ...BASE, recordState: "complete" })).toBe(true);
  });

  it("reads an item with the stated interruption (R-143)", () => {
    const items = ITEMS.map((item) => ({ ...item, interruption: { cause: "unclean_close", statedBy: "client" } }));
    expect(readStepsNotReceived(withField({ evidenceKind: "declared", items }))).toEqual(items);
  });

  it.each([
    ["an interruption of an unknown cause", { evidenceKind: "declared", items: [{ ...ITEMS[0], interruption: { cause: "crash", statedBy: "client" } }] }],
    ["null", null],
    ["a list", []],
    ["another kind", { evidenceKind: "observed", items: ITEMS }],
    ["no list", { evidenceKind: "declared" }],
    ["an item without a time", { evidenceKind: "declared", items: [{}] }],
    ["a time that is not text", { evidenceKind: "declared", items: [{ previousEndedAt: 1, nextStartedAt: "x" }] }],
  ])("refuses %s without throwing", (_, field) => {
    expect(readStepsNotReceived(withField(field))).toBeNull();
    expect(summaryAgrees(withField(field))).toBe(false);
  });

  it("writes one instant for equal minutes without a range or a guessed duration", () => {
    const minute = "2026-10-12T08:02:00.000Z";
    const line = stepsNotReceivedLine({ previousEndedAt: minute, nextStartedAt: minute }, () => "10:02");
    expect(line).toBe("Dio ranijih koraka nije stigao na poslužitelj: 10:02.");
  });

  it.each([
    ["2026-03-29T00:59:00Z", "2026-03-29T01:00:00Z", "između 29. 3. 2026. u 01:59 (UTC+1) i 29. 3. 2026. u 03:00 (UTC+2)"],
    ["2026-10-25T00:59:00Z", "2026-10-25T01:00:00Z", "između 25. 10. 2026. u 02:59 (UTC+2) i 25. 10. 2026. u 02:00 (UTC+1)"],
    ["2026-10-25T02:30:00+02:00", "2026-10-25T02:30:00+01:00", "između 25. 10. 2026. u 02:30 (UTC+2) i 25. 10. 2026. u 02:30 (UTC+1)"],
    ["2026-10-25T00:30:00Z", "2026-10-25T02:30:00+02:00", "25. 10. 2026. u 02:30"],
    ["2026-10-25T01:00:00Z", "2026-10-25T00:59:00Z", "prije 25. 10. 2026. u 02:59"],
    ["2026-10-25T00:20:00Z", "2026-10-25T03:30:00+03:00", "između 25. 10. 2026. u 02:20 i 25. 10. 2026. u 02:30"],
  ])("shows both offsets only when Zagreb changes clocks from %s to %s", (previousEndedAt, nextStartedAt, expected) => {
    const line = stepsNotReceivedLine({ previousEndedAt, nextStartedAt }, declaredAt, zagrebOffset);
    expect(line).toBe(`Dio ranijih koraka nije stigao na poslužitelj: ${expected}.`);
  });

  it("leaves a regional clock alone without its own offset formatter", () => {
    const step = { previousEndedAt: "2026-10-25T00:30:00Z", nextStartedAt: "2026-10-25T01:30:00Z" };
    const utc = (iso: string) => iso.slice(11, 16);
    expect(stepsNotReceivedLine(step, utc)).toBe("Dio ranijih koraka nije stigao na poslužitelj: između 00:30 i 01:30.");
    expect(stepsNotReceivedLine(step, utc, () => "+00:00")).toBe(stepsNotReceivedLine(step, utc));
  });

  it.each([
    ["invalid", "2026-10-25T01:00:00Z"],
    ["2026-03-29T00:59:00Z", "invalid"],
  ])("keeps the existing text without requesting offsets for an unreadable boundary %s to %s", (previousEndedAt, nextStartedAt) => {
    const step = { previousEndedAt, nextStartedAt };
    const unexpected = () => { throw new Error("Unreadable boundary"); };
    expect(stepsNotReceivedLine(step, declaredAt, unexpected)).toBe(stepsNotReceivedLine(step, declaredAt));
  });

  it("writes a reversed pair as before the later step, without a range, on every surface", () => {
    const pair = { previousEndedAt: "2026-10-19T08:20:00.000Z", nextStartedAt: "2026-10-19T08:10:00.000Z" };
    const reversed = withField({ evidenceKind: "declared", items: [pair] }, { gaps: { evidenceKind: "observed", items: [pair] } });
    expect(summaryAgrees(reversed)).toBe(true);
    const html = renderToStaticMarkup(createElement(ProcessSummaryView, { summary: reversed }));
    const part = html.slice(html.indexOf('data-part="gaps"'));
    expect(part).toContain("prije");
    expect(part).not.toContain("između 19.");
    expect(part).not.toContain(" – ");
    const places = importantPlaces(reversed, null);
    expect(places.map((p) => p.when.startsWith("prije "))).toEqual([true, true]);
    expect(places[1]!.what).toContain("Vrsta dokaza: izjavljeno.");
    expect(gapsBanner([pair])).not.toContain("Od verzije");
    expect(momentsOf(reversed, null).map((m) => m.kind === "gap" && m.at)).toEqual([pair.nextStartedAt, pair.nextStartedAt]);
  });

  it("tells the two hours apart on every summary when the autumn clock repeats one", () => {
    // 02:30 summer time, then 02:10 winter time, forty minutes later.
    const pair = { previousEndedAt: "2026-10-25T00:30:00.000Z", nextStartedAt: "2026-10-25T01:10:00.000Z" };
    const repeated = withField({ evidenceKind: "declared", items: [pair] }, { gaps: { evidenceKind: "observed", items: [pair] } });
    const html = renderToStaticMarkup(createElement(ProcessSummaryView, { summary: repeated }));
    const rows = html.slice(html.indexOf('data-part="gaps"')).split("<li ").slice(1);
    const places = importantPlaces(repeated, null);
    for (const row of [...rows, places[0]!.when, places[1]!.when, places[1]!.what]) {
      expect(row).toContain("(UTC+2)");
      expect(row).toContain("(UTC+1)");
    }
    expect(rows).toHaveLength(2);
  });

  it("takes the offset from the zone the stamp writes the clock in, not from Zagreb", () => {
    // The same repeated hour, read in London: 01:30 summer time, 01:10 winter time.
    const pair = { previousEndedAt: "2026-10-25T00:30:00.000Z", nextStartedAt: "2026-10-25T01:10:00.000Z" };
    const repeated = withField({ evidenceKind: "declared", items: [pair] }, { gaps: { evidenceKind: "observed", items: [pair] } });
    const timeZone = "Europe/London";
    const london: Stamp = {
      ...DEFAULT_STAMP,
      dateTime: (instant) => formatDateTime(instant, "hr", { timeZone }),
      offset: (instant) => zoneOffset(instant, timeZone),
    };
    const places = importantPlaces(repeated, null, london);
    for (const text of [places[0]!.when, places[1]!.when, places[1]!.what]) {
      expect(text).toContain("01:30 (UTC+1)");
      expect(text).toContain("01:10 (UTC+0)");
      expect(text).not.toContain("(UTC+2)");
    }
  });

  it("is listed as declared rows among the gaps, with its note", () => {
    const html = renderToStaticMarkup(createElement(ProcessSummaryView, { summary: SUMMARY }));
    const part = html.slice(html.indexOf('data-part="gaps"'));
    expect(part).not.toContain(t.gaps.none);
    expect(part.match(/<li /g)).toHaveLength(2);
    expect(part).toContain("između 19. listopada 2026. u 10:10 i 19. listopada 2026. u 10:20.");
    expect(part).toContain("prije 19. listopada 2026. u 10:40.");
    expect(part).toContain(t.gaps.stepsNotReceived.note);
    expect(part).toContain(`${t.evidenceKind}: ${t.evidenceKinds.declared}`);
    expect(html).toContain(t.recordState.has_gaps);
  });

  it("reaches the teacher's lists and counts", () => {
    expect(isEmpty(withField({ evidenceKind: "declared", items: ITEMS }, { sessions: { ...BASE.sessions, count: 0, items: [] } }))).toBe(false);
    expect(importantPlaces(SUMMARY, null).map((p) => p.key)).toEqual(["steps:0", "steps:1"]);
    expect(momentsOf(SUMMARY, null)).toMatchObject([{ kind: "gap", at: ITEMS[0]!.previousEndedAt }, { kind: "gap", at: ITEMS[1]!.nextStartedAt }]);
    const input = { document: null, summary: SUMMARY, details: null, range: null, receipt: undefined };
    expect(glanceOf(input).gaps).toBe(2);
    expect(digestOf(input).find((r) => r.id === "record")!.value).toContain("2 praznine");
  });
});

it("disambiguates the same Zagreb day across UTC dates, keeping other pairs unchanged", () => {
  const clock = (iso: string) => iso;
  const from = "2026-10-24T22:05:00Z", to = "2026-10-25T01:06:00Z";
  expect(zagrebPair(from, to, clock)).toEqual({ from: from + " (UTC+2)", to: to + " (UTC+1)" });
  for (const pair of [
    { from: "2026-10-24T21:59:00Z", to }, { from: to, to: from }, { from, to: from }, { from: "?", to },
  ]) expect(zagrebPair(pair.from, pair.to, clock)).toEqual(pair);
  expect(stepsNotReceivedLine({ previousEndedAt: "2026-10-24T21:59:00Z", nextStartedAt: to }, clock, zagrebOffset))
    .toContain("2026-10-24T21:59:00Z (UTC+2) i 2026-10-25T01:06:00Z (UTC+1)");
});

it("leaves the cause unknown for both observed and declared gaps", () => {
  const summary: ProcessSummaryV1 = {
    ...SUMMARY,
    gaps: { evidenceKind: "observed", items: [
      { previousEndedAt: "2026-10-19T08:30:00.000Z", nextStartedAt: "2026-10-19T08:35:00.000Z" },
    ] },
  };
  const html = renderToStaticMarkup(createElement(ProcessSummaryView, { summary }));
  const part = html.slice(html.indexOf('data-part="gaps"'));
  expect(part.match(/Uzrok nepoznat\./g)).toHaveLength(3);
  for (const mixed of [true, false]) {
    const meta = observedGapMeta("Razmak u zapisu.", mixed);
    expect(meta).toContain("Razmak u zapisu. Uzrok nepoznat.");
    expect(meta.includes(t.evidenceKinds.observed)).toBe(mixed);
  }
});
