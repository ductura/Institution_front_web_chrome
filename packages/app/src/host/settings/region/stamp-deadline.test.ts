import { describe, expect, it } from "vitest";
import { formatDate, formatDateTime } from "@ductura/ui";

import { summaryLines } from "../../student/notice/summary";
import { courseLine } from "../../student/work/frame";
import { revisionDueText, stateLine, type Facts } from "../../teacher/n06/model";
import { showDate } from "../../thesis/stages-student/model";
import { dateOptions, formatDeadline, regionOf, zoneOffset, type Stamp } from "./region";

// A deadline set at 00:30 on 1 December in Zagreb is 23:30 on 30 November in London: the person's zone must
// never move the day, so every deadline also names the institution's clock (review of #2513, point 1).
const london = regionOf({ timeZone: "Europe/London", dateFormat: "dd.mm.yyyy", timeFormat: "24h" });
const stamp: Stamp = {
  date: (i) => formatDate(i, "hr", dateOptions(london)),
  dateTime: (i) => formatDateTime(i, "hr", dateOptions(london)),
  deadline: (i) => formatDeadline(i, "hr", london),
  offset: (i) => zoneOffset(i, london.timeZone),
};
const DUE = "2026-11-30T23:30:00.000Z"; // 1 Dec 2026, 00:30 in Zagreb
const ZAGREB_DAY = "1.12.2026";

describe("deadlines name the institution's clock when the zone differs", () => {
  it("shows the day in Zagreb beside the person's own", () => {
    expect(stamp.deadline(DUE)).toContain("30.11.2026");
    expect(stamp.deadline(DUE)).toContain(ZAGREB_DAY);
    expect(stamp.dateTime(DUE)).not.toContain(ZAGREB_DAY);
  });

  it("course line, stage dates, revision deadline, submission receipt and notice summary use it", () => {
    expect(courseLine("Course A", DUE, undefined, stamp)).toContain(ZAGREB_DAY);
    expect(showDate(DUE, stamp, true)).toContain(ZAGREB_DAY);
    expect(showDate(DUE, stamp)).not.toContain(ZAGREB_DAY);
    expect(revisionDueText({ dueAt: DUE } as never, stamp)).toContain(ZAGREB_DAY);
    const facts = { state: "predano", receipt: { submittedAt: "2026-11-30T20:00:00.000Z", dueAt: DUE, afterDeadline: false, version: 1, record: "complete" } } as unknown as Facts;
    expect(stateLine(facts, stamp)).toContain(ZAGREB_DAY);
    const view = { dueAt: DUE, wordMin: null, wordMax: null, aiPurposes: [] } as never;
    expect(summaryLines(view, stamp.deadline).join(" ")).toContain(ZAGREB_DAY);
  });
});
