import { describe, expect, it } from "vitest";
import { formatDate, formatDateTime } from "@ductura/ui";

import { historyDay } from "../../shared/document-history/day";
import { claimLines, historyRow } from "../../shared/document-history/model";
import { courseLine } from "../../student/work/frame";
import { receiptLine } from "../../student/submission/withdraw/model";
import { summaryLines } from "../../student/notice/summary";
import { formatDefense } from "../../thesis/stage/model";
import { showDate } from "../../thesis/stages-student/model";
import { DEFAULT_STAMP, dateOptions, formatDeadline, regionOf, zoneOffset, type Stamp } from "./region";

// POST-WEB-REGIJA-DATUMI-3: the models take the person's region as a `Stamp`; without one they write the defaults.
const london = regionOf({ timeZone: "Europe/London", dateFormat: "yyyy-mm-dd", timeFormat: "12h" });
const stamp: Stamp = {
  date: (i) => formatDate(i, "hr", dateOptions(london)),
  dateTime: (i) => formatDateTime(i, "hr", dateOptions(london)),
  deadline: (i) => formatDeadline(i, "hr", london),
  offset: (i) => zoneOffset(i, london.timeZone),
};
const INSTANT = "2026-12-20T10:00:00.000Z";
const own = stamp.dateTime(INSTANT);
const plain = DEFAULT_STAMP.dateTime(INSTANT);

describe("part 3 models follow the stamp", () => {
  it("the stamp really differs from the default", () => {
    expect(own).not.toBe(plain);
  });

  it("course line", () => {
    expect(courseLine("Course A", INSTANT)).toContain(plain);
    expect(courseLine("Course A", INSTANT, undefined, stamp)).toContain(own);
  });

  it("withdrawal receipt line", () => {
    const receipt = { withdrawalId: "w-1", assignmentId: "a-1", revision: 2, withdrawnAt: INSTANT, signature: "sig", envelope: null } as never;
    expect(receiptLine(receipt)).toContain(plain);
    expect(receiptLine(receipt, stamp)).toContain(own);
  });

  it("notice summary default time", () => {
    const view = { dueAt: INSTANT, wordMin: null, wordMax: null, aiPolicy: "prohibited", aiPurposes: [] } as never;
    expect(summaryLines(view)[0]).toContain(plain);
    expect(summaryLines(view, stamp.dateTime)[0]).toContain(own);
  });

  it("thesis stage dates", () => {
    expect(formatDefense(INSTANT)).toBe(plain);
    expect(formatDefense(INSTANT, stamp)).toBe(own);
    expect(showDate(INSTANT)).toBe(plain);
    expect(showDate(INSTANT, stamp)).toBe(own);
    expect(showDate(null, stamp)).toBeNull();
  });

  it("document history", () => {
    const record = { id: "i-1", importedAt: INSTANT, source: "docx", claims: { createdAt: INSTANT } } as never;
    const ownDay = historyDay(INSTANT, london);
    expect(ownDay).toContain(formatDate(INSTANT, "hr", dateOptions(london)));
    expect(ownDay).not.toBe(historyDay(INSTANT));
    expect(historyRow(record).small).toContain(historyDay(INSTANT));
    expect(historyRow(record, london).small).toContain(ownDay);
    expect(claimLines({ createdAt: INSTANT } as never)[0]?.value).toBe(historyDay(INSTANT));
    expect(claimLines({ createdAt: INSTANT } as never, london)[0]?.value).toBe(ownDay);
  });
});
