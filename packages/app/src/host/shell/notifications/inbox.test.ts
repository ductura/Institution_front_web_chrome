import { describe, expect, it } from "vitest";

import vectors from "../../../../../../src/client/migration-contract-vectors.generated.json" with { type: "json" };

import { archiveStep, contractInbox, inboxItem, inboxRoute, INBOX_KINDS, markInboxRead, readInbox, readMentorshipInbox, readMutedKinds, readQuestionnaireInbox, readWorkEventInbox, readAnnouncementInbox, readRetentionInbox, readGradeInbox, WORK_EVENT_KINDS, writeMutedKinds, readUnreadIds, type InboxAnswer, type InboxTransport } from "./inbox";
import { gradeTextEn, notificationKindText, teacherLine } from "./text";
import { applyReads, entriesOf, INITIAL } from "./notifications-state";

// Invented identifiers only.
const ID = "00000000-0000-4000-8000-000000001701";
const ID2 = "00000000-0000-4000-8000-000000001702";
const TARGET = "a5000000-0000-4000-8000-000000000001";
const item = (over: Record<string, unknown> = {}) =>
  ({ id: ID, kind: "assignment_version", targetId: TARGET, createdAt: "2026-11-21T08:00:00.000Z", readAt: null, ...over });

/** What the reader makes of an item: the archive fields filled in. */
const parsed = (over: Record<string, unknown> = {}) => ({ ...item(over), archivedAt: null, snoozedUntil: null, archivable: true, studentId: null, studentName: null, courseId: null });

const answering = (list: InboxAnswer | (() => Promise<InboxAnswer>), mark: InboxAnswer = { ok: true, body: undefined }): InboxTransport => ({
  list: typeof list === "function" ? list : async () => list,
  markRead: async () => mark,
});

describe("P-1 inbox over notifications.list.get", () => {
  it("reads the contract's page and keeps nextBefore", async () => {
    const read = await readInbox(answering({ ok: true, body: { notifications: [item(), item({ id: ID2, kind: "deadline_reminder", readAt: "2026-11-21T09:00:00.000Z" })], nextBefore: ID2 } }));
    expect(read).toEqual({ kind: "available", items: [parsed(), parsed({ id: ID2, kind: "deadline_reminder", readAt: "2026-11-21T09:00:00.000Z" })], nextBefore: ID2 });
  });
  it("skips an unknown kind or a broken item and keeps the rest (PD-9)", async () => {
    const read = await readInbox(answering({ ok: true, body: { notifications: [item({ kind: "grade_published" }), item({ id: "x" }), item({ createdAt: "yesterday" }), item({ id: ID2 })], nextBefore: null } }));
    expect(read.kind === "available" && read.items.map((i) => i.id)).toEqual([ID2]);
  });
  it("is unavailable for a page that is not the contract's envelope, signed out on 401", async () => {
    expect(await readInbox(answering({ ok: true, body: { items: [] } }))).toEqual({ kind: "unavailable" });
    expect(await readInbox(answering({ ok: true, body: { notifications: Array.from({ length: 51 }, () => item()), nextBefore: null } }))).toEqual({ kind: "unavailable" });
    expect(await readInbox(answering({ ok: true, body: { notifications: [], nextBefore: "nope" } }))).toEqual({ kind: "unavailable" });
    expect(await readInbox(answering({ ok: false, status: 503 }))).toEqual({ kind: "unavailable" });
    expect(await readInbox(answering({ ok: false, status: 401 }))).toEqual({ kind: "signedOut" });
    expect(await readInbox(answering(() => Promise.reject(new Error("net"))))).toEqual({ kind: "unavailable" });
  });
  it("knows every kind of the contract, each with its own text", () => {
    const contractKinds = new Set((vectors as Array<{ route: string; response?: { body?: { notifications?: Array<{ kind: string }> } } }>)
      .filter((v) => v.route === "notifications.list.get")
      .flatMap((v) => v.response?.body?.notifications?.map((n) => n.kind) ?? []));
    for (const kind of contractKinds) expect(INBOX_KINDS).toContain(kind);
    for (const kind of INBOX_KINDS) {
      expect(inboxItem(item({ kind }))?.kind).toBe(kind);
      expect(notificationKindText[kind]).toMatch(/\S/);
    }
    expect(new Set(Object.values(notificationKindText)).size).toBe(INBOX_KINDS.length + 10); // + the two grade lines, questionnaire_opened, mentorship_opened, the teacher's three, course_announcement, retention_warning, conversation_message
  });
  it("leads each kind to its page", () => {
    expect(inboxRoute({ kind: "assignment_version", targetId: TARGET })).toBe(`/student/zadatak/${TARGET}`);
    expect(inboxRoute({ kind: "deadline_reminder", targetId: TARGET })).toBe(`/student/zadatak/${TARGET}`);
    expect(inboxRoute({ kind: "comment_posted", targetId: TARGET })).toBe(`/student/radni-prostor/${TARGET}`);
    expect(inboxRoute({ kind: "submission_recorded", targetId: TARGET })).toBe(`/student/radni-prostor/${TARGET}/predaja/potvrda`);
    expect(inboxRoute({ kind: "course_handover", targetId: TARGET })).toBe("/student/moji-kolegiji");
    expect(inboxRoute({ kind: "course_handover", targetId: TARGET }, true)).toBe("/nastavnik/moji-kolegiji");
    expect(inboxRoute({ kind: "questionnaire_opened", targetId: TARGET })).toBe(`/student/upitnici#upitnik-${TARGET}`);
  });
});

describe("VIZ-OBAVIJESTI questionnaire notifications over notifications.questionnaires.list.get", () => {
  const COURSE = "c5000000-0000-4000-8000-000000000001";
  const q = (over: Record<string, unknown> = {}) => ({ id: ID, kind: "questionnaire_opened", targetId: TARGET, courseId: COURSE, createdAt: "2026-11-21T08:00:00.000Z", readAt: null, ...over });
  const withQuestionnaires = (answer: InboxAnswer): InboxTransport => ({ ...answering({ ok: true, body: { notifications: [], nextBefore: null } }), listQuestionnaires: async () => answer });

  it("reads the questionnaire page and keeps only its own kind", async () => {
    const read = await readQuestionnaireInbox(withQuestionnaires({ ok: true, body: { notifications: [q(), q({ id: ID2, kind: "assignment_version" })], nextBefore: null } }));
    expect(read.kind === "available" && read.items.map((i) => i.id)).toEqual([ID]);
  });
  it("the main page leaves the questionnaire kind out", async () => {
    const read = await readInbox(answering({ ok: true, body: { notifications: [q()], nextBefore: null } }));
    expect(read.kind === "available" && read.items).toEqual([]);
  });
  it("a transport without the route reads as an empty page; a failing one as unavailable or signed out", async () => {
    expect(await readQuestionnaireInbox(answering({ ok: true, body: undefined }))).toEqual({ kind: "available", items: [], nextBefore: null });
    expect(await readQuestionnaireInbox(withQuestionnaires({ ok: false, status: 503 }))).toEqual({ kind: "unavailable" });
    expect(await readQuestionnaireInbox(withQuestionnaires({ ok: false, status: 401 }))).toEqual({ kind: "signedOut" });
  });
  it("is the one route the contract extract has for it, with the contract's own vector", async () => {
    const vector = (vectors as Array<{ route: string; name: string; response: { body: { notifications: unknown[] } } }>)
      .find((v) => v.route === "notifications.questionnaires.list.get" && v.name === "inbox");
    const read = await readQuestionnaireInbox(withQuestionnaires({ ok: true, body: vector?.response.body }));
    expect(read.kind === "available" && read.items.map((i) => i.kind)).toEqual(["questionnaire_opened", "questionnaire_opened"]);
  });
  it("asks the contract client for the route and marks through notifications.read.post", async () => {
    const seen: string[] = [];
    const inbox = contractInbox(async (input, init) => {
      seen.push(`${init?.method ?? "GET"} ${new URL(String(input), "http://x").pathname}`);
      return String(input).endsWith("/read") ? new Response(null, { status: 204 }) : new Response(JSON.stringify({ notifications: [q()], nextBefore: null }), { status: 200, headers: { "content-type": "application/json" } });
    });
    globalThis.location ??= { origin: "http://127.0.0.1" } as Location;
    const read = await readQuestionnaireInbox(inbox);
    expect(read.kind === "available" && read.items.map((i) => i.targetId)).toEqual([TARGET]);
    await markInboxRead(inbox, ID);
    expect(seen).toEqual(["GET /api/v1/notifications/questionnaires", `POST /api/v1/notifications/${ID}/read`]);
  });
});

describe("P-1 marking read over notifications.read.post", () => {
  it("is marked on 204; 401, 404 and the rest are told apart; a bad id is not sent", async () => {
    expect(await markInboxRead(answering({ ok: true, body: {} }), ID)).toEqual({ kind: "marked" });
    expect(await markInboxRead(answering({ ok: true, body: {} }, { ok: false, status: 401 }), ID)).toEqual({ kind: "signedOut" });
    expect(await markInboxRead(answering({ ok: true, body: {} }, { ok: false, status: 404 }), ID)).toEqual({ kind: "notFound" });
    expect(await markInboxRead(answering({ ok: true, body: {} }, { ok: false, status: 503 }), ID)).toEqual({ kind: "unavailable" });
    let sent = 0;
    const counting: InboxTransport = { list: async () => ({ ok: true, body: {} }), markRead: async () => { sent += 1; return { ok: true, body: undefined }; } };
    expect(await markInboxRead(counting, "../x")).toEqual({ kind: "notFound" });
    expect(sent).toBe(0);
  });
});

describe("P-1 contract transport", () => {
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  it("calls the contract's routes and returns the page", async () => {
    const seen: string[] = [];
    const inbox = contractInbox(async (input, init) => {
      seen.push(`${init?.method ?? "GET"} ${new URL(String(input)).pathname}${new URL(String(input)).search}`);
      return String(input).endsWith("/read") ? new Response(null, { status: 204 }) : json(200, { notifications: [item()], nextBefore: null });
    });
    globalThis.location ??= { origin: "http://127.0.0.1" } as Location;
    expect(await readInbox(inbox)).toEqual({ kind: "available", items: [parsed()], nextBefore: null });
    expect(await readInbox(inbox, ID2)).toMatchObject({ kind: "available" });
    expect(await markInboxRead(inbox, ID)).toEqual({ kind: "marked" });
    expect(seen).toEqual(["GET /api/v1/notifications", `GET /api/v1/notifications?before=${ID2}`, `POST /api/v1/notifications/${ID}/read`]);
  });
  it("keeps a page the generated client refuses for an unknown kind, so the rest still shows", async () => {
    globalThis.location ??= { origin: "http://127.0.0.1" } as Location;
    const inbox = contractInbox(async () => json(200, { notifications: [item({ kind: "grade_published" }), item({ id: ID2 })], nextBefore: null }));
    const read = await readInbox(inbox);
    expect(read.kind === "available" && read.items.map((i) => i.id)).toEqual([ID2]);
  });
  it("says unavailable on 503 and signed out on 401", async () => {
    globalThis.location ??= { origin: "http://127.0.0.1" } as Location;
    expect(await readInbox(contractInbox(async () => json(503, { code: "unavailable" })))).toEqual({ kind: "unavailable" });
    expect(await readInbox(contractInbox(async () => json(401, { code: "unauthorized" })))).toEqual({ kind: "signedOut" });
  });
});

describe("VIZ-OBAVIJESTI mark all reaches every page of both inboxes", () => {
  const uid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
  const page = (ids: number[], kind: string, next: number | null, readAt: string | null = null) =>
    ({ ok: true, body: { notifications: ids.map((n) => ({ id: uid(n), kind, targetId: TARGET, createdAt: "2026-11-21T08:00:00.000Z", readAt })), nextBefore: next === null ? null : uid(next) } }) as InboxAnswer;

  it("follows nextBefore through every page of the main and the questionnaire inbox and keeps only the unread", async () => {
    const asked: string[] = [];
    const transport: InboxTransport = {
      list: async (before) => { asked.push(`main ${before ?? "first"}`); return before === undefined ? page([1, 2], "assignment_version", 2) : page([3], "deadline_reminder", null); },
      listQuestionnaires: async (before) => { asked.push(`q ${before ?? "first"}`); return before === undefined ? page([11], "questionnaire_opened", 11) : page([12, 13], "questionnaire_opened", null, "2026-11-22T08:00:00.000Z"); },
      markRead: async () => ({ ok: true, body: undefined }),
    };
    expect((await readUnreadIds(transport)).sort()).toEqual([uid(1), uid(2), uid(3), uid(11)]);
    expect(asked.sort()).toEqual([`main ${uid(2)}`, "main first", `q ${uid(11)}`, "q first"].sort());
  });

  it("stops at a cursor that repeats and keeps what it found when a page fails", async () => {
    let calls = 0;
    const transport: InboxTransport = {
      list: async () => { calls += 1; return page([1], "assignment_version", 5); },
      listQuestionnaires: async () => ({ ok: false, status: 503 }),
      markRead: async () => ({ ok: true, body: undefined }),
    };
    expect(await readUnreadIds(transport)).toEqual([uid(1)]);
    expect(calls).toBe(2);
  });
});
describe("WEB-OBAV-ARHIVA-KLIJENT the server's archive", () => {
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  const SNOOZE = "2026-12-05T07:00:00.000Z";
  globalThis.location ??= { origin: "http://127.0.0.1" } as Location;

  it("reads archivedAt and snoozedUntil of a line, and refuses a malformed instant", () => {
    expect(inboxItem(item({ archivedAt: "2026-12-04T08:00:00.000Z", snoozedUntil: null }))).toMatchObject({ archivedAt: "2026-12-04T08:00:00.000Z", snoozedUntil: null, archivable: true });
    expect(inboxItem(item({ snoozedUntil: SNOOZE }))?.snoozedUntil).toBe(SNOOZE);
    expect(inboxItem(item({ archivedAt: "jučer" }))).toBeNull();
  });

  it("sends archive, restore and snooze to their routes and mutes through muted-kinds", async () => {
    const seen: string[] = [];
    const inbox = contractInbox(async (input, init) => {
      const url = new URL(String(input));
      seen.push(`${init?.method ?? "GET"} ${url.pathname}${typeof init?.body === "string" ? ` ${init.body}` : ""}`);
      return url.pathname.includes("/muted-kinds") ? json(200, { kinds: ["comment_posted"] }) : new Response(null, { status: 204 });
    });
    expect(await archiveStep(inbox, "archive", ID)).toEqual({ kind: "done" });
    expect(await archiveStep(inbox, "restore", ID)).toEqual({ kind: "done" });
    expect(await archiveStep(inbox, "snooze", ID, SNOOZE)).toEqual({ kind: "done" });
    expect(await writeMutedKinds(inbox, ["comment_posted"])).toEqual(["comment_posted"]);
    expect(await readMutedKinds(inbox)).toEqual(["comment_posted"]);
    expect(seen).toHaveLength(5);
    expect(seen[0]).toMatch(new RegExp(`^POST /api/v1/notifications/${ID}/archive`));
    expect(seen[1]).toMatch(new RegExp(`^POST /api/v1/notifications/${ID}/restore`));
    expect(seen[2]).toContain(`"until":"${SNOOZE}"`);
    expect(seen[3]).toMatch(/^PUT .*muted-kinds\/all .*comment_posted/);
  });

  it("tells 401, 404, 422 and 503 apart and never throws; a bad id is not sent", async () => {
    const status = (code: number): InboxTransport => ({ list: async () => ({ ok: true, body: {} }), markRead: async () => ({ ok: true, body: undefined }), archive: async () => ({ ok: false, status: code }) });
    expect(await archiveStep(status(401), "archive", ID)).toEqual({ kind: "signedOut" });
    expect(await archiveStep(status(404), "archive", ID)).toEqual({ kind: "notFound" });
    expect(await archiveStep(status(422), "archive", ID)).toEqual({ kind: "invalid" });
    expect(await archiveStep(status(503), "archive", ID)).toEqual({ kind: "unavailable" });
    expect(await archiveStep({ ...status(503), archive: async () => { throw new Error("net"); } }, "archive", ID)).toEqual({ kind: "unavailable" });
    expect(await archiveStep(status(503), "snooze", ID)).toEqual({ kind: "unavailable" });
    expect(await archiveStep(status(503), "archive", "../x")).toEqual({ kind: "notFound" });
  });

  it("keeps the last muted kinds when the server does not answer (null)", async () => {
    const down: InboxTransport = { list: async () => ({ ok: true, body: {} }), markRead: async () => ({ ok: true, body: undefined }), mutedKinds: async () => ({ ok: false, status: 503 }), setMutedKinds: async () => ({ ok: true, body: { kinds: "all" } }) };
    expect(await readMutedKinds(down)).toBeNull();
    expect(await writeMutedKinds(down, [])).toBeNull();
    expect(await readMutedKinds({ list: down.list, markRead: down.markRead })).toBeNull();
  });

  describe("mentorship notifications", () => {
    const m = (over: Record<string, unknown> = {}) => ({ id: ID, targetId: TARGET, workType: "bachelor_thesis", topic: null, mentorName: null, createdAt: "2026-12-04T08:00:00.000Z", readAt: null, ...over });
    const page = (notifications: unknown[]): InboxTransport => ({ list: async () => ({ ok: true, body: {} }), markRead: async () => ({ ok: true, body: undefined }), listMentorship: async () => ({ ok: true, body: { notifications, nextBefore: null } }) });

    it("stamps the kind the page does not carry and offers no archive without the fields (older SRV)", async () => {
      const read = await readMentorshipInbox(page([m()]));
      expect(read.kind === "available" && read.items).toEqual([{ id: ID, kind: "mentorship_opened", targetId: TARGET, createdAt: "2026-12-04T08:00:00.000Z", readAt: null, archivedAt: null, snoozedUntil: null, archivable: false, studentId: null, studentName: null, courseId: null }]);
    });
    it("offers the archive once the page carries the fields, and takes the values", async () => {
      const read = await readMentorshipInbox(page([m({ archivedAt: null, snoozedUntil: null }), m({ id: ID2, archivedAt: "2026-12-04T09:00:00.000Z" })]));
      expect(read.kind === "available" && read.items.map((i) => [i.archivable, i.archivedAt])).toEqual([[true, null], [true, "2026-12-04T09:00:00.000Z"]]);
    });
    it("is an empty page without that route, and leads to Moje mentorstvo", async () => {
      expect(await readMentorshipInbox({ list: async () => ({ ok: true, body: {} }), markRead: async () => ({ ok: true, body: undefined }) })).toEqual({ kind: "available", items: [], nextBefore: null });
      expect(inboxRoute({ kind: "mentorship_opened", targetId: TARGET })).toBe("/student/zahtjev-za-mentorstvo");
    });
    it("is read through the generated client's route", async () => {
      const seen: string[] = [];
      const inbox = contractInbox(async (input) => { seen.push(new URL(String(input)).pathname); return json(200, { notifications: [m()], nextBefore: null }); });
      const read = await readMentorshipInbox(inbox);
      expect(read.kind === "available" && read.items[0]?.kind).toBe("mentorship_opened");
      expect(seen[0]).toMatch(/notifications.*mentorship/);
    });
  });
});

const STUDENT = "b6000000-0000-4000-8000-000000000002";
const work = (over: Record<string, unknown> = {}) => item({ kind: "submission_received", studentId: STUDENT, ...over });

describe("NF-N-OBAV-WEB: the teacher's inbox over notifications.work-events.list.get", () => {
  const page = (body: unknown): InboxTransport => ({ ...answering({ ok: true, body: undefined }), listWorkEvents: async () => ({ ok: true, body }) });

  it("reads the three kinds and keeps studentId; no name is invented when the server returns none", async () => {
    const read = await readWorkEventInbox(page({
      notifications: WORK_EVENT_KINDS.map((kind, i) => work({ kind, id: `00000000-0000-4000-8000-00000000180${i}` })), nextBefore: null,
    }));
    expect(read.kind === "available" && read.items.map((i) => [i.kind, i.studentId, i.studentName])).toEqual(
      WORK_EVENT_KINDS.map((kind) => [kind, STUDENT, null]),
    );
  });
  it("takes a student's name only when the server returns one", async () => {
    const read = await readWorkEventInbox(page({ notifications: [work({ studentName: "  Ogledna Studentica " })], nextBefore: null }));
    expect(read.kind === "available" && read.items[0]?.studentName).toBe("Ogledna Studentica");
    expect(teacherLine("submission_received", "Ogledna Studentica")).toBe("Student je predao rad: Ogledna Studentica");
    expect(teacherLine("submission_received", null)).toBe("Student je predao rad");
  });
  it("skips a kind it does not know without an error (the rest stays)", async () => {
    const read = await readWorkEventInbox(page({ notifications: [work({ kind: "grade_published" }), work({ id: ID2, kind: "revision_sent" })], nextBefore: null }));
    expect(read.kind === "available" && read.items.map((i) => i.id)).toEqual([ID2]);
  });
  it("does not take a student kind from the teacher's page", async () => {
    const read = await readWorkEventInbox(page({ notifications: [item({ kind: "comment_posted" })], nextBefore: null }));
    expect(read).toEqual({ kind: "available", items: [], nextBefore: null });
  });
  it("is unavailable (not an error line) on 403/404, and an empty page without the route", async () => {
    for (const status of [401, 403, 404, 503]) {
      expect((await readWorkEventInbox({ ...answering({ ok: true, body: undefined }), listWorkEvents: async () => ({ ok: false, status }) })).kind).not.toBe("available");
    }
    expect(await readWorkEventInbox(answering({ ok: true, body: undefined }))).toEqual({ kind: "available", items: [], nextBefore: null });
  });
  it("leads each line to its page", () => {
    expect(inboxRoute({ kind: "submission_received", targetId: TARGET })).toBe(`/nastavnik/zadatak/${TARGET}/predaje`);
    expect(inboxRoute({ kind: "revision_sent", targetId: TARGET })).toBe(`/nastavnik/zadatak/${TARGET}/predaje`);
    expect(inboxRoute({ kind: "mentorship_requested", targetId: TARGET })).toBe("/nastavnik/radovi-uz-mentora");
  });
  it("reaches the route only through the generated client (contract vector of the extract)", async () => {
    const seen: string[] = [];
    const inbox = contractInbox(async (input) => { seen.push(String(input)); return new Response(JSON.stringify({ notifications: [], nextBefore: null }), { status: 200, headers: { "content-type": "application/json" } }); });
    await readWorkEventInbox(inbox);
    expect(seen.map((u) => new URL(u, "http://x").pathname)).toEqual(["/api/v1/notifications/work-events"]);
  });
});

describe("NF-N-OBJAVA-WEB: the student's course announcements over notifications.course-announcements.list.get", () => {
  const COURSE = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0e10";
  const row = (over: Record<string, unknown> = {}) => ({ id: ID, kind: "course_announcement", targetId: TARGET, courseId: COURSE, createdAt: "2026-12-01T09:00:00.000Z", readAt: null, ...over });
  const page = (body: unknown): InboxTransport => ({ ...answering({ ok: true, body: undefined }), listAnnouncements: async () => ({ ok: true, body }) });
  it("keeps the course of a line, and skips a line that names none", async () => {
    const read = await readAnnouncementInbox(page({ notifications: [row(), row({ id: ID2, courseId: undefined })], nextBefore: null }));
    expect(read.kind === "available" && read.items.map((i) => [i.id, i.courseId])).toEqual([[ID, COURSE]]);
  });
  it("skips another kind, and a refusal is not an error line", async () => {
    const read = await readAnnouncementInbox(page({ notifications: [row({ kind: "grade_published" })], nextBefore: null }));
    expect(read).toEqual({ kind: "available", items: [], nextBefore: null });
    for (const status of [403, 404, 500]) expect((await readAnnouncementInbox({ ...answering({ ok: true, body: undefined }), listAnnouncements: async () => ({ ok: false, status }) })).kind).not.toBe("available");
    expect((await readAnnouncementInbox({ ...answering({ ok: true, body: undefined }), listAnnouncements: async () => ({ ok: false, status: 401 }) })).kind).toBe("signedOut");
  });
  it("a transport without the route reads as an empty page", async () => {
    expect(await readAnnouncementInbox(answering({ ok: true, body: undefined }))).toEqual({ kind: "available", items: [], nextBefore: null });
  });
  it("leads to the course of the announcement, and to the courses when the course is not known", () => {
    expect(inboxRoute({ kind: "course_announcement", targetId: TARGET, courseId: COURSE })).toBe(`/student/moji-kolegiji/${COURSE}#objava-${TARGET}`);
    expect(inboxRoute({ kind: "course_announcement", targetId: TARGET })).toBe("/student/moji-kolegiji");
  });
  it("is marked read with the others, over every page", async () => {
    const seen: string[] = [];
    const inbox: InboxTransport = {
      ...answering({ ok: true, body: { notifications: [], nextBefore: null } }),
      listAnnouncements: async () => { seen.push("a"); return { ok: true, body: { notifications: [row()], nextBefore: null } }; },
    };
    expect(await readUnreadIds(inbox)).toEqual([ID]);
    expect(seen).toEqual(["a"]);
  });
  it("reaches the route only through the generated client", async () => {
    const seen: string[] = [];
    const inbox = contractInbox(async (input) => { seen.push(String(input)); return new Response(JSON.stringify({ notifications: [row()], nextBefore: null }), { status: 200, headers: { "content-type": "application/json" } }); });
    const read = await readAnnouncementInbox(inbox);
    expect(seen.map((u) => new URL(u, "http://x").pathname)).toEqual(["/api/v1/notifications/course-announcements"]);
    expect(read.kind === "available" && read.items[0]?.courseId).toBe(COURSE);
  });
});

describe("NF-S-ARHIVA-WEB: the student's retention warnings over notifications.retention-warnings.list.get", () => {
  const row = (over: Record<string, unknown> = {}) => ({ id: ID, kind: "retention_warning", targetId: TARGET, documentId: "rad-izmisljeni-1", deletesAt: "2027-01-18T00:00:00.000Z", createdAt: "2026-12-19T09:00:00.000Z", readAt: null, ...over });
  const page = (body: unknown): InboxTransport => ({ ...answering({ ok: true, body: undefined }), listRetention: async () => ({ ok: true, body }) });
  it("keeps the day of deletion of a line, and skips a line that names none", async () => {
    const read = await readRetentionInbox(page({ notifications: [row(), row({ id: ID2, deletesAt: "sutra" })], nextBefore: null }));
    expect(read.kind === "available" && read.items.map((i) => [i.id, i.kind, i.deletesAt])).toEqual([[ID, "retention_warning", "2027-01-18T00:00:00.000Z"]]);
  });
  it("is an empty page without the route, and a refusal is not an error line", async () => {
    expect(await readRetentionInbox(answering({ ok: true, body: undefined }))).toEqual({ kind: "available", items: [], nextBefore: null });
    expect((await readRetentionInbox({ ...answering({ ok: true, body: undefined }), listRetention: async () => ({ ok: false, status: 403 }) })).kind).toBe("unavailable");
  });
  it("leads to the archive and is marked read with the others", async () => {
    expect(inboxRoute({ kind: "retention_warning", targetId: TARGET })).toBe("/student/moji-zadaci/arhiva");
    const inbox: InboxTransport = { ...answering({ ok: true, body: { notifications: [], nextBefore: null } }), listRetention: async () => ({ ok: true, body: { notifications: [row()], nextBefore: null } }) };
    expect(await readUnreadIds(inbox)).toEqual([ID]);
  });
  it("reaches the route only through the generated client", async () => {
    const seen: string[] = [];
    const inbox = contractInbox(async (input) => { seen.push(String(input)); return new Response(JSON.stringify({ notifications: [row()], nextBefore: null }), { status: 200, headers: { "content-type": "application/json" } }); });
    const read = await readRetentionInbox(inbox);
    expect(seen.map((u) => new URL(u, "http://x").pathname)).toEqual(["/api/v1/notifications/retention-warnings"]);
    expect(read.kind === "available" && read.items[0]?.deletesAt).toBe("2027-01-18T00:00:00.000Z");
  });
});

describe("OC-28, OC-16: the student's grade lines over notifications.grades.list.get", () => {
  const row = (kind: string) => ({ id: kind === "grade_published" ? ID : ID2, kind, targetId: TARGET, documentId: "rad-izmisljeni-1", createdAt: "2026-12-31T09:00:00.000Z", readAt: null });
  const body = { notifications: [row("grade_published"), row("grade_changed")], nextBefore: null };
  const grades = (answer: InboxAnswer): InboxTransport => ({ ...answering({ ok: true, body: undefined }), listGrades: async () => answer });

  it("says only that a grade was published or changed, in both languages, and leads to the work", async () => {
    const read = await readGradeInbox(grades({ ok: true, body }));
    const state = applyReads(INITIAL, { kind: "available", items: [], nextBefore: null }, { kind: "unavailable" }, undefined, undefined, undefined, undefined, undefined, undefined, read);
    const entries = (english: boolean) => entriesOf(state, (n) => inboxRoute(n), undefined, undefined, undefined, "student", undefined, english);
    expect(entries(false).map((e) => [e.text, e.href, e.canMute])).toEqual([
      ["Ocjena je objavljena", `/student/radni-prostor/${TARGET}`, false],
      ["Ocjena je promijenjena", `/student/radni-prostor/${TARGET}`, false],
    ]);
    expect(entries(true).map((e) => e.text)).toEqual([gradeTextEn.grade_published, gradeTextEn.grade_changed]);
  });

  it("leaves the other lines alone on a server without the route", async () => {
    const read = await readGradeInbox(grades({ ok: false, status: 404 }));
    expect(read.kind).toBe("unavailable");
    const main = { kind: "available" as const, items: [inboxItem(row("grade_published"), ["grade_published"])!], nextBefore: null };
    const state = applyReads(INITIAL, main, { kind: "unavailable" }, undefined, undefined, undefined, undefined, undefined, undefined, read);
    expect([state.status, state.items.length]).toEqual(["ready", 1]);
  });

  it("is marked read with the others and reaches the route through the generated client", async () => {
    expect(await readUnreadIds({ ...answering({ ok: true, body: { notifications: [], nextBefore: null } }), listGrades: async () => ({ ok: true, body }) })).toEqual([ID, ID2]);
    const seen: string[] = [];
    const inbox = contractInbox(async (input) => { seen.push(String(input)); return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } }); });
    const read = await readGradeInbox(inbox);
    expect(seen.map((u) => new URL(u, "http://x").pathname)).toEqual(["/api/v1/notifications/grades"]);
    expect(read.kind === "available" && read.items.length).toBe(2);
  });
});
