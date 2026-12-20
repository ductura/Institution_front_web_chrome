import { describe, expect, it } from "vitest";

import { receiptIcs, receiptIcsFile } from "./calendar";

const NOW = Date.parse("2026-11-26T08:00:00.000Z");
const event = { assignmentId: "a-1", title: "Ogledni esej", course: "Ogledni kolegij", dueAt: "2026-12-15T22:59:00.000Z" };

describe("receiptIcs", () => {
  it("makes one event with title, course and deadline only", () => {
    const ics = receiptIcs(event, NOW)!;
    expect(ics.file).toBe("ductura-rok-a-1.ics");
    expect(ics.text.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics.text.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(ics.text.match(/BEGIN:VEVENT/g)).toHaveLength(1);
    expect(ics.text).toContain("DTSTART:20261215T225900Z");
    expect(ics.text).toContain("SUMMARY:Rok: Ogledni esej (Ogledni kolegij)");
    expect(ics.text).toContain("UID:a-1@ductura.invalid");
  });
  it("escapes special characters and folds long lines", () => {
    const ics = receiptIcs({ ...event, title: "A, B; C ".repeat(12), course: "K" }, NOW)!;
    expect(ics.text).toContain("\\,");
    for (const line of ics.text.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
  });
  it("gives nothing for a deadline that is no instant", () => {
    expect(receiptIcs({ ...event, dueAt: "uskoro" }, NOW)).toBeNull();
    expect(receiptIcs({ ...event, dueAt: "" }, NOW)).toBeNull();
  });
  it("keeps the file name safe", () => {
    expect(receiptIcsFile("../x y")).toBe("ductura-rok-xy.ics");
    expect(receiptIcsFile("///")).toBe("ductura-rok-rad.ics");
  });
});
