import { describe, expect, it } from "vitest";

import type { ProcessSummaryV1 } from "../../../../../../src/client/process-summary.ts";
import { momentsOf, parseReady } from "./defense-moments-model";

const span = (from: string, to: string) => ({ from: `2026-11-${from}:00.000Z`, to: `2026-11-${to}:00.000Z` });
const paste = (at: string, characters: number) => ({ at: span(at, at), characters, origin: "not_observed" as const });
const summary = (sessions: ReturnType<typeof span>[], listed: ReturnType<typeof paste>[]): ProcessSummaryV1 => ({
  summaryFormat: "ductus-process-summary-v1", sessions: { evidenceKind: "observed", breakAboveMinutes: 30, count: sessions.length, items: sessions },
  pastes: { evidenceKind: "observed", listedAboveCharacters: 100, listed, smallerCount: 0 }, gaps: { evidenceKind: "observed", items: [] }, recordState: "complete",
});
const PAGE = "/aplikacija/student/radni-prostor/ogledni/reprodukcija";

describe("moments to prepare the defence on (R-15)", () => {
  it("are the first and the longest session, the pasted texts and the submitted versions, in order of time and each with its place", () => {
    const moments = momentsOf(summary([span("02T10:00", "02T10:20"), span("05T10:00", "05T12:00")], [paste("05T11:00", 412)]), [
      { kind: "checkpoint", revision: 2, savedMinute: "2026-11-05T12:00:00.000Z" },
      { kind: "submission", revision: 9, savedMinute: "2026-11-09T10:00:00.000Z" }, { kind: "submission", revision: 4, savedMinute: "2026-11-06T10:00:00.000Z" },
    ], PAGE);
    expect(moments.map((m) => m.what)).toEqual(["Početak rada", "Najdulja sesija pisanja", "Zalijepljen tekst, 412 znakova", "1. predana verzija", "2. predana verzija"]);
    expect(moments.map((m) => m.href)).toEqual([
      `${PAGE}?sesija=${encodeURIComponent("2026-11-02T10:00:00.000Z")}`, `${PAGE}?sesija=${encodeURIComponent("2026-11-05T10:00:00.000Z")}`,
      `${PAGE}?mjesto=${encodeURIComponent("2026-11-05T11:00:00.000Z")}`, `${PAGE}?iz=history&verzija=4`, `${PAGE}?iz=history&verzija=9`,
    ]);
    expect(moments[4]!.question).toBe("Što ste promijenili do 2. predane verzije i zašto?");
  });

  it("the only session is one moment, and a record with nothing in it has none", () => {
    expect(momentsOf(summary([span("02T10:00", "02T10:20")], []), [], PAGE)).toHaveLength(1);
    expect(momentsOf(summary([], []), [], PAGE)).toEqual([]);
  });

  it("keeps the five largest pasted texts, and two alike in one minute stay two", () => {
    const listed = [paste("02T10:01", 300), paste("02T10:01", 300), ...[101, 102, 500, 600, 700].map((n, i) => paste(`02T11:0${i}`, n))];
    const moments = momentsOf(summary([], listed), [], PAGE);
    expect(moments.map((m) => m.what.match(/\d+/)![0])).toEqual(["300", "300", "500", "600", "700"]);
    expect(new Set(moments.map((m) => m.key)).size).toBe(5);
  });

  it("asks about the text and says nothing about the student", () => {
    const all = momentsOf(summary([span("02T10:00", "02T10:20"), span("05T10:00", "05T12:00")], [paste("05T11:00", 412)]), [], PAGE).map((m) => `${m.what} ${m.question}`).join(" ");
    expect(all).not.toMatch(/sumnj|rizi|sporo|brzo|%|ocjen/i);
  });

  it("reads back only a list of keys", () => {
    expect(parseReady(["session:a", 5, null, "x".repeat(101)])).toEqual(["session:a"]);
    expect(parseReady({ "session:a": true })).toEqual([]);
  });
});
