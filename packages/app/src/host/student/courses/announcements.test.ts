// NF-N-OBJAVA-WEB: the course announcements' read. Invented data only.
import { describe, expect, it, vi } from "vitest";
import { announcementOf, appendPage, pageOf, readAnnouncements, type AnnouncementsReadCall } from "./announcements";
import { stubCall } from "../../shared/api-call-stub";

const A = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0e01";
const B = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0e02";
const COURSE = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0e10";
const row = (id: string, extra: object = {}) => ({
  announcementId: id, groupId: null, title: "Promjena termina", body: "Predavanje je u srijedu.", authorId: "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0e20",
  correctsId: null, createdAt: "2026-12-01T09:00:00.000Z", ...extra,
});

describe("announcementOf", () => {
  it("keeps a row of the contract's shape", () => {
    expect(announcementOf(row(A))).toEqual({ announcementId: A, groupId: null, title: "Promjena termina", body: "Predavanje je u srijedu.", createdAt: "2026-12-01T09:00:00.000Z", correctsId: null });
  });
  it.each([
    ["no id", row("x")], ["empty title", row(A, { title: "" })], ["title over 120", row(A, { title: "a".repeat(121) })],
    ["empty body", row(A, { body: "" })], ["body over 4000", row(A, { body: "a".repeat(4001) })], ["bad group", row(A, { groupId: "nije-uuid" })],
    ["bad time", row(A, { createdAt: "jučer" })], ["not an object", "tekst"], ["array", []],
  ])("skips %s", (_name, raw) => expect(announcementOf(raw)).toBeNull());
  it("counts characters, not UTF-16 units", () => expect(announcementOf(row(A, { title: "😀".repeat(120) }))).not.toBeNull());
});

describe("pageOf", () => {
  it("skips one bad row and keeps the rest", () => {
    expect(pageOf({ announcements: [row(A), { nope: 1 }, row(B)], nextBefore: null })?.announcements.map((a) => a.announcementId)).toEqual([A, B]);
  });
  it("is not a page when the envelope is wrong or too long", () => {
    expect(pageOf(null)).toBeNull();
    expect(pageOf({ announcements: "x" })).toBeNull();
    expect(pageOf({ announcements: [], nextBefore: 5 })).toBeNull();
    expect(pageOf({ announcements: Array.from({ length: 51 }, () => row(A)), nextBefore: null })).toBeNull();
  });
});

describe("readAnnouncements", () => {
  const answer = (result: { ok: boolean; status: number; body?: unknown }): AnnouncementsReadCall => stubCall<AnnouncementsReadCall>(vi.fn(async () => result.ok ? { ...result, ok: true as const } : { ...result, ok: false as const, code: "x" }));
  it("reads by the role's own route, and sends `before` only when asked", async () => {
    const call = vi.fn(async () => ({ ok: true, status: 200, body: { courseId: COURSE, announcements: [row(A)], nextBefore: B } }));
    const read = await readAnnouncements("student", COURSE, undefined, call as AnnouncementsReadCall);
    expect(read).toMatchObject({ kind: "ready", page: { nextBefore: B } });
    expect(call).toHaveBeenCalledWith("student.course-announcements.get", { params: { courseId: COURSE }, query: {}, body: undefined });
    await readAnnouncements("teacher", COURSE, B, call as AnnouncementsReadCall);
    expect(call).toHaveBeenLastCalledWith("teacher.course-announcements.get", { params: { courseId: COURSE }, query: { before: B }, body: undefined });
  });
  it("tells 401, 403 and the rest apart; a throw and a wrong body are unavailable, never an empty list", async () => {
    expect((await readAnnouncements("student", COURSE, undefined, answer({ ok: false, status: 401 }))).kind).toBe("signedOut");
    expect((await readAnnouncements("student", COURSE, undefined, answer({ ok: false, status: 403 }))).kind).toBe("denied");
    expect((await readAnnouncements("student", COURSE, undefined, answer({ ok: false, status: 404 }))).kind).toBe("unavailable");
    expect((await readAnnouncements("student", COURSE, undefined, answer({ ok: true, status: 200, body: { x: 1 } }))).kind).toBe("unavailable");
    expect((await readAnnouncements("student", COURSE, undefined, vi.fn(async () => { throw new Error("mreža"); }))).kind).toBe("unavailable");
    expect((await readAnnouncements("student", "")).kind).toBe("unavailable");
  });
});

describe("appendPage", () => {
  it("never shows the same announcement twice", () => {
    const a = announcementOf(row(A))!;
    const b = announcementOf(row(B))!;
    expect(appendPage([a], [a, b]).map((x) => x.announcementId)).toEqual([A, B]);
  });
});
