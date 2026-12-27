import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { digestOf, glanceOf } from "../../../packages/app/src/host/teacher/work-digest/model";
import { gapsBanner } from "../../../packages/app/src/host/teacher/n06/model";
import { momentsOf } from "../../../packages/app/src/host/teacher/work-origin/moments";
import { isEmpty } from "../../../packages/app/src/host/teacher/n10/model";
import { importantPlaces } from "../../../packages/app/src/host/teacher/work/review/pg-model";
import { summaryAgrees, type ProcessSummaryV1 } from "../../client/process-summary";
import { messagesHr } from "../../lib/i18n/messages.hr";
import { ProcessSummaryView } from "./ProcessSummaryView";
import { gapCount, readStepsNotReceived, stepsNotReceivedLine } from "./steps-not-received";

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

  it.each([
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
