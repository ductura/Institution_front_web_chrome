import { describe, expect, it } from "vitest";

import type { InboxItem } from "./inbox";
import { applyMarked, applyRead, applyReads, entriesOf, INITIAL, textOf, unreadOf } from "./notifications-state";

const n = (id: string, readAt: string | null, kind: InboxItem["kind"] = "comment_posted"): InboxItem =>
  ({ id, kind, targetId: "t" + id, createdAt: "2026-11-03T09:14:00.000Z", readAt });
const page = (items: InboxItem[]) => ({ kind: "available" as const, items, nextBefore: null });

describe("notifications state", () => {
  it("a read replaces the list and the count follows without a reload", () => {
    const a = applyRead(INITIAL, page([n("1", null)]));
    expect(unreadOf(a)).toBe(1);
    const b = applyRead(a, page([n("1", null), n("2", null)]));
    expect(unreadOf(b)).toBe(2);
  });
  it("an unavailable read keeps the list and flags it", () => {
    const a = applyRead(INITIAL, page([n("1", null)]));
    expect(applyRead(a, { kind: "unavailable" })).toEqual({ status: "unavailable", items: a.items });
  });
  it("marking reads one item and lowers the count; an already read item is untouched", () => {
    const a = applyRead(INITIAL, page([n("1", null), n("2", "2026-11-03T10:00:00.000Z")]));
    const b = applyMarked(a, "1", "2026-11-04T08:00:00.000Z");
    expect(unreadOf(b)).toBe(0);
    expect(applyMarked(b, "2", "2026-12-01T00:00:00.000Z").items[1]!.readAt).toBe("2026-11-03T10:00:00.000Z");
  });
  it("entries lead where the caller says, carry Croatian text and Zagreb time", () => {
    const [e] = entriesOf(applyRead(INITIAL, page([n("1", null)])), (item) => `/rad/${item.targetId}`);
    expect(e).toMatchObject({ href: "/rad/t1", text: "Novi komentar uz rad", read: false });
    expect(e!.when).toContain("10:14");
  });
});

describe("P-2 deadline reminder", () => {
  const reminder = n("1", null, "deadline_reminder");
  const known = new Map([["t1", { title: "Esej o izmišljenom gradu", dueAt: "2026-12-15T22:59:00.000Z" }]]);
  it("names the assignment and its deadline in Zagreb time when the assignment is known", () => {
    expect(textOf(reminder, known)).toBe("Rok za zadatak Esej o izmišljenom gradu: " + new Date("2026-12-15T22:59:00.000Z")
      .toLocaleString("hr-HR", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Zagreb" }));
    expect(textOf(reminder, known)).toContain("23:59");
  });
  it("falls back to the plain line when the assignment or its date is not known, and for other kinds", () => {
    expect(textOf(reminder)).toBe("Podsjetnik na rok zadatka");
    expect(textOf(reminder, new Map())).toBe("Podsjetnik na rok zadatka");
    expect(textOf(reminder, new Map([["t1", { title: "X", dueAt: "no" }]]))).toBe("Podsjetnik na rok zadatka");
    expect(textOf(n("2", null, "comment_posted"), known)).toBe("Novi komentar uz rad");
  });
  it("shows it in the bell's entries", () => {
    const [e] = entriesOf(applyRead(INITIAL, page([reminder])), () => "/zadatak/t1", known);
    expect(e!.text.startsWith("Rok za zadatak Esej o izmišljenom gradu: ")).toBe(true);
  });
});

describe("VIZ-OBAVIJESTI the two routes together", () => {
  const q = (id: string, createdAt: string): InboxItem => ({ id, kind: "questionnaire_opened", targetId: "q" + id, createdAt, readAt: null });
  it("merges newest first and gives the questionnaire its own icon and route", () => {
    const state = applyReads(INITIAL, page([n("1", null)]), page([q("2", "2026-11-04T09:00:00.000Z")]));
    expect(state.items.map((i) => i.id)).toEqual(["2", "1"]);
    const [first] = entriesOf(state, (i) => `/x/${i.id}`);
    expect(first).toMatchObject({ id: "2", kind: "questionnaire", text: "Otvoren je novi upitnik" });
  });
  it("a failed questionnaire read keeps the questionnaire lines already known; a failed main read is unavailable", () => {
    const a = applyReads(INITIAL, page([n("1", null)]), page([q("2", "2026-11-04T09:00:00.000Z")]));
    const b = applyReads(a, page([n("1", null)]), { kind: "unavailable" });
    expect(b.status).toBe("ready");
    expect(b.items.map((i) => i.id)).toEqual(["2", "1"]);
    expect(applyReads(a, { kind: "unavailable" }, page([])).status).toBe("unavailable");
  });
});