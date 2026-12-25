import { describe, expect, it } from "vitest";

import type { InboxItem } from "./inbox";
import { applyArchive, applyMuted, applyMarked, applyRead, applyReads, entriesOf, INITIAL, kindOf, textOf, unreadOf } from "./notifications-state";
import { bellLabels, notificationKindText, teacherKindText, teacherSettings } from "./text";

const n = (id: string, readAt: string | null, kind: InboxItem["kind"] = "comment_posted"): InboxItem =>
  ({ id, kind, targetId: "t" + id, createdAt: "2026-11-03T09:14:00.000Z", readAt, archivedAt: null, snoozedUntil: null, archivable: true, studentId: null, studentName: null, courseId: null });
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
    expect(applyRead(a, { kind: "unavailable" })).toEqual({ status: "unavailable", items: a.items, muted: [] });
  });
  it("marking reads one item and lowers the count; an already read item is untouched", () => {
    const a = applyRead(INITIAL, page([n("1", null), n("2", "2026-11-03T10:00:00.000Z")]));
    const b = applyMarked(a, "1", "2026-11-04T08:00:00.000Z");
    expect(unreadOf(b)).toBe(0);
    expect(applyMarked(b, "2", "2026-12-01T00:00:00.000Z").items[1]!.readAt).toBe("2026-11-03T10:00:00.000Z");
  });
  it("entries lead where the caller says, carry Croatian text and Zagreb time", () => {
    const [e] = entriesOf(applyRead(INITIAL, page([n("1", null)])), (item) => `/student/radni-prostor/${item.targetId}`);
    expect(e).toMatchObject({ href: "/student/radni-prostor/t1", text: "Novi komentar uz rad", read: false });
    expect(e!.when).toContain("10:14");
  });
});

describe("P-2 deadline reminder", () => {
  const reminder = n("1", null, "deadline_reminder");
  const known = new Map([["t1", { title: "Esej o oglednom gradu", dueAt: "2026-12-15T22:59:00.000Z" }]]);
  it("names the assignment and its deadline in Zagreb time when the assignment is known", () => {
    expect(textOf(reminder, known)).toBe("Rok za zadatak Esej o oglednom gradu: " + "15. prosinca 2026. u 23:59");
    expect(textOf(reminder, known)).toContain("23:59");
  });
  it("falls back to the plain line when the assignment or its date is not known, and for other kinds", () => {
    expect(textOf(reminder)).toBe("Podsjetnik na rok zadatka");
    expect(textOf(reminder, new Map())).toBe("Podsjetnik na rok zadatka");
    expect(textOf(reminder, new Map([["t1", { title: "X", dueAt: "no" }]]))).toBe("Podsjetnik na rok zadatka");
    expect(textOf(n("2", null, "comment_posted"), known)).toBe("Novi komentar uz rad");
  });
  it("shows it in the bell's entries", () => {
    const [e] = entriesOf(applyRead(INITIAL, page([reminder])), () => "/student/zadatak/t1", known);
    expect(e!.text.startsWith("Rok za zadatak Esej o oglednom gradu: ")).toBe(true);
  });
});

describe("the short card's words", () => {
  it("names the assignment in a second row only when it is known and the sentence does not say it", () => {
    const known = new Map([["t1", { title: "Esej o oglednom gradu", dueAt: "2026-12-15T22:59:00.000Z" }]]);
    const about = (kind: InboxItem["kind"], names?: typeof known) => entriesOf(applyRead(INITIAL, page([n("1", null, kind)])), () => "/", names)[0]!.about;
    expect(about("comment_posted", known)).toBe("Esej o oglednom gradu");
    expect(about("comment_posted")).toBeUndefined();
    expect(about("deadline_reminder", known)).toBeUndefined();
  });
  it("counts in Croatian", () => {
    expect([2, 4, 5, 11, 12, 14, 21, 22, 25, 112].map(bellLabels.toastMany)).toEqual([
      "2 nove obavijesti", "4 nove obavijesti", "5 novih obavijesti", "11 novih obavijesti", "12 novih obavijesti", "14 novih obavijesti",
      "21 nova obavijest", "22 nove obavijesti", "25 novih obavijesti", "112 novih obavijesti",
    ]);
  });
});

describe("VIZ-OBAVIJESTI the two routes together", () => {
  const q = (id: string, createdAt: string): InboxItem => ({ id, kind: "questionnaire_opened", targetId: "q" + id, createdAt, readAt: null, archivedAt: null, snoozedUntil: null, archivable: true, studentId: null, studentName: null, courseId: null });
  it("distinguishes questionnaires sharing a landing page while retaining repeated reminders for one", () => {
    const first = q("1", "2026-11-04T09:00:00.000Z");
    const another = q("2", first.createdAt);
    const repeated = { ...first, id: "3" };
    const entries = entriesOf(applyReads(INITIAL, page([]), page([first, another, repeated])), () => "/student/upitnici");
    const subjects = new Map(entries.map(e => [e.id, e.subject]));
    expect(subjects.get("1")).toBeTruthy();
    expect(subjects.get("1")).toBe(subjects.get("3"));
    expect(subjects.get("1")).not.toBe(subjects.get("2"));
  });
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

describe("the server's archive in the state", () => {
  const read = (items: InboxItem[]) => applyRead(INITIAL, page(items));
  it("archives, snoozes and restores the lines named, nothing else", () => {
    const a = read([n("1", null), n("2", null)]);
    const b = applyArchive(a, ["1"], { archivedAt: "2026-12-04T08:00:00.000Z", snoozedUntil: null });
    expect(b.items.map((i) => i.archivedAt)).toEqual(["2026-12-04T08:00:00.000Z", null]);
    const c = applyArchive(b, ["1"], { archivedAt: null, snoozedUntil: "2026-12-05T07:00:00.000Z" });
    expect(c.items[0]).toMatchObject({ archivedAt: null, snoozedUntil: "2026-12-05T07:00:00.000Z" });
    expect(applyArchive(c, ["1"], { archivedAt: null, snoozedUntil: null }).items).toEqual(a.items);
  });
  it("keeps the muted kinds across a read, and a failed mentorship read keeps its lines", () => {
    const m = { ...n("m", null, "mentorship_opened"), archivable: false };
    const a = applyMuted(applyReads(INITIAL, page([n("1", null)]), page([]), page([m])), ["comment_posted"]);
    expect(a.muted).toEqual(["comment_posted"]);
    const b = applyReads(a, page([n("1", null)]), page([]), { kind: "unavailable" });
    expect(b.items.map((i) => i.id)).toEqual(["1", "m"]);
    expect(b.muted).toEqual(["comment_posted"]);
    expect(entriesOf(b, () => "/x").find((e) => e.id === "m")).toMatchObject({ kind: "mentorship", archivable: false });
  });
});

describe("submission_recorded follows the latest submission state", () => {
  const recorded = n("1", null, "submission_recorded");
  it("says recorded by default and withdrawn when the assignment's latest event is a withdrawal", () => {
    expect(textOf(recorded)).toBe("Predaja je zabilježena");
    expect(textOf(recorded, undefined, new Set(["t1"]))).toBe("Predaja je povučena");
    expect(textOf(recorded, undefined, new Set(["other"]))).toBe("Predaja je zabilježena");
  });
  it("applies in the bell's entries", () => {
    const [e] = entriesOf(applyRead(INITIAL, page([recorded])), () => "/x", undefined, new Set(["t1"]));
    expect(e!.text).toBe("Predaja je povučena");
  });
});

describe("NF-N-OBAV-WEB: the teacher's lines in the state", () => {
  const t = (id: string, kind: InboxItem["kind"], studentName: string | null = null): InboxItem => ({ ...n(id, null, kind), studentId: null, studentName });

  it("names what happened, and a student only when the server returned the name", () => {
    expect(textOf(t("1", "submission_received"))).toBe("Student je predao rad");
    expect(textOf(t("2", "revision_sent"))).toBe("Stigla je dorada");
    expect(textOf(t("3", "mentorship_requested"))).toBe("Novi zahtjev za mentorstvo");
    expect(textOf(t("4", "revision_sent", "Ogledni Student"))).toBe("Stigla je dorada: Ogledni Student");
  });
  it("merges the teacher's page newest first, and keeps its lines when that page fails", () => {
    const old = { ...t("1", "submission_received"), createdAt: "2026-11-03T08:00:00.000Z" };
    const fresh = { ...t("2", "mentorship_requested"), createdAt: "2026-11-03T10:00:00.000Z" };
    const main = { kind: "available" as const, items: [n("3", null)], nextBefore: null };
    const none = { kind: "available" as const, items: [], nextBefore: null };
    const first = applyReads(INITIAL, main, none, none, { kind: "available", items: [old, fresh], nextBefore: null });
    expect(first.items.map((i) => i.id)).toEqual(["2", "3", "1"]);
    expect(applyReads(first, main, none, none, { kind: "unavailable" }).items.map((i) => i.id)).toEqual(["2", "3", "1"]);
  });
  it("gives every teacher kind an icon and a text of its own", () => {
    for (const kind of ["submission_received", "revision_sent", "mentorship_requested"] as const) expect(kindOf[kind]).toBeDefined();
  });
  it("keeps the teacher's wording clear of the forbidden terms of PRODUCT §5", () => {
    const words = Object.values(teacherKindText).join(" ") + Object.values(teacherSettings.kinds).join(" ") + teacherSettings.hint;
    expect(words).not.toMatch(/sumnj|plagij|kasni|AI|rizik|aktivn|brz|sporo|minut/i);
  });
});

describe("NF-N-OBJAVA-WEB: a course announcement in the student's bell", () => {
  const COURSE = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0e10";
  const line = { ...n("a1", null, "course_announcement"), courseId: COURSE };
  it("is read with the others, newest first, and says what happened without a title or a count of anything", () => {
    const old = { ...n("c1", null), createdAt: "2026-11-01T09:00:00.000Z" };
    const fresh = { ...line, createdAt: "2026-12-01T09:00:00.000Z" };
    const state = applyReads(INITIAL, page([old]), page([]), page([]), page([]), page([fresh]));
    expect(state.items.map((i) => i.id)).toEqual(["a1", "c1"]);
    const [first] = entriesOf(state, () => "/x");
    expect(first).toMatchObject({ text: "Nova obavijest kolegija", kind: "course", canMute: false });
    expect(notificationKindText.course_announcement).toBe("Nova obavijest kolegija");
  });
  it("a failed announcement read keeps the lines already known, and does not make the bell unavailable", () => {
    const first = applyReads(INITIAL, page([]), page([]), page([]), page([]), page([line]));
    const second = applyReads(first, page([]), page([]), page([]), page([]), { kind: "unavailable" });
    expect(second.status).toBe("ready");
    expect(second.items.map((i) => i.id)).toEqual(["a1"]);
  });
  it("takes the icon of the course", () => expect(kindOf.course_announcement).toBe("course"));
});

describe("NF-S-ARHIVA-WEB retention warning", () => {
  it("names the day of deletion in Zagreb and keeps the line when another read of its kind fails", () => {
    const warning: InboxItem = { ...n("9", null, "retention_warning"), deletesAt: "2027-01-17T23:30:00.000Z" };
    expect(textOf(warning)).toBe("Rad se briše 18. 1. 2027. po roku čuvanja. Izvezite ga iz arhive.");
    expect(textOf({ ...warning, deletesAt: undefined })).toBe(notificationKindText.retention_warning);
    expect(kindOf.retention_warning).toBe("deadline");
    const a = applyReads(INITIAL, page([]), page([]), page([]), page([]), page([]), page([warning]));
    expect(entriesOf(a, () => "/x")[0]).toMatchObject({ kind: "deadline", canMute: false });
    expect(applyReads(a, page([]), page([]), page([]), page([]), page([]), { kind: "unavailable" }).items.map((x) => x.id)).toEqual(["9"]);
  });
});
