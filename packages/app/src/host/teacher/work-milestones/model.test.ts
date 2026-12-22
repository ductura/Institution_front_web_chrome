import { describe, expect, it } from "vitest";

import { messagesHr } from "@/lib/i18n/messages.hr";
import { dueText } from "../../shared/milestone-due";
import { workMilestonesMessages } from "./messages.hr";
import { buildDue, rowsOf, todayZagreb, withDue, type Milestone } from "./model";

const M = (id: string, title: string, dueAt: string | null, description = ""): Milestone => ({ id, title, description, dueAt });

describe("rowsOf", () => {
  it("keeps the server order and shows the deadline in Zagreb time", () => {
    const rows = rowsOf([M("a", " Nacrt ", "2026-12-14T22:59:00Z", " Prva verzija "), M("b", "Cjelina", null)]);
    expect(rows.map((r) => r.title)).toEqual(["Nacrt", "Cjelina"]);
    expect(rows[0]).toMatchObject({ description: "Prva verzija", due: "14. 12. 2026.", dueDay: "2026-12-14" });
    expect(rows[1]).toMatchObject({ due: null, dueDay: "" });
  });
  it("drops an entry without a title", () => {
    expect(rowsOf([M("a", "  ", null)])).toEqual([]);
  });
  it("a deadline that is not an instant reads as no deadline", () => {
    expect(dueText("nije datum")).toBeNull();
    expect(rowsOf([M("a", "X", "nije datum")])[0]).toMatchObject({ due: null, dueDay: "" });
  });
});

describe("buildDue", () => {
  const today = "2026-12-01";
  it("takes the end of the chosen Zagreb day", () => {
    expect(buildDue("2026-12-14", today)).toEqual({ ok: true, dueAt: "2026-12-14T22:59:00.000Z" });
    expect(buildDue("2026-07-14", "2026-07-01")).toEqual({ ok: true, dueAt: "2026-07-14T21:59:00.000Z" });
  });
  it("refuses no date and a day before today; today itself is allowed", () => {
    expect(buildDue("", today)).toEqual({ ok: false, error: "noDate" });
    expect(buildDue("2026-11-30", today)).toEqual({ ok: false, error: "pastDue" });
    expect(buildDue(today, today).ok).toBe(true);
  });
  it("todayZagreb follows the Zagreb day, not UTC", () => {
    expect(todayZagreb(Date.parse("2026-12-14T23:30:00Z"))).toBe("2026-12-15");
  });
});

describe("withDue", () => {
  it("replaces one deadline and leaves the others as the same objects", () => {
    const all = [M("AA", "A", null), M("bb", "B", "2026-12-01T10:00:00Z")];
    const next = withDue(all, "aa", "2026-12-20T10:00:00Z");
    expect(next[0]!.dueAt).toBe("2026-12-20T10:00:00Z");
    expect(next[1]).toBe(all[1]);
  });
});

describe("messages", () => {
  it("name nothing of the student's planner", () => {
    const all = JSON.stringify(workMilestonesMessages) + String(workMilestonesMessages.due("x")) + workMilestonesMessages.changeFor("x");
    expect(all).not.toMatch(/napredak|ritam|po danu|planer|dnevni cilj|riječi/i);
    expect(messagesHr).toBeDefined();
  });
});
