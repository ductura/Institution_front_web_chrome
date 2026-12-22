// NF-A-OBAVIJEST-WEB: the draft's limits and the one send, over a stub transport answering with invented data.
import { describe, expect, it, vi } from "vitest";

import { BODY_MAX, TITLE_MAX, draftProblems, sendAnnouncement, type Draft } from "./announcements";

const BASE = "https://ductura.example.invalid";
const COURSE = "11111111-1111-4111-8111-111111111111";
const reply = (status: number, body: unknown) => vi.fn(async (_url: URL | RequestInfo, _init?: RequestInit) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }));
const error = (code: string, status: number) => ({ error: code, code, messageKey: `errors.${code}`, status });
const SENT = { announcementId: "22222222-2222-4222-8222-222222222222", recipientCount: 12, emailSentCount: 3, createdAt: "2026-12-19T10:00:00.000Z" };
const draft = (over: Partial<Draft> = {}): Draft => ({ audience: { kind: "students" }, title: "Ogledna obavijest", body: "Tekst za probu.", ...over });

describe("draftProblems", () => {
  it("accepts a whole draft for each audience", () => {
    expect(draftProblems(draft())).toEqual([]);
    expect(draftProblems(draft({ audience: { kind: "teachers" } }))).toEqual([]);
    expect(draftProblems(draft({ audience: { kind: "study_year", studyYear: 8 } }))).toEqual([]);
    expect(draftProblems(draft({ audience: { kind: "course", courseId: COURSE } }))).toEqual([]);
  });

  it("names what is missing or too long, counting characters, not code units", () => {
    expect(draftProblems(draft({ title: "  ", body: "" }))).toEqual(["titleEmpty", "bodyEmpty"]);
    expect(draftProblems(draft({ title: "a".repeat(TITLE_MAX + 1) }))).toEqual(["titleLong"]);
    expect(draftProblems(draft({ title: "😀".repeat(TITLE_MAX) }))).toEqual([]);
    expect(draftProblems(draft({ body: "b".repeat(BODY_MAX + 1) }))).toEqual(["bodyLong"]);
    expect(draftProblems(draft({ body: "b".repeat(BODY_MAX) }))).toEqual([]);
  });

  it("refuses a year outside 1 to 8, a course that is no identifier, a NUL and a lone surrogate", () => {
    expect(draftProblems(draft({ audience: { kind: "study_year", studyYear: 0 } }))).toEqual(["audience"]);
    expect(draftProblems(draft({ audience: { kind: "study_year", studyYear: 9 } }))).toEqual(["audience"]);
    expect(draftProblems(draft({ audience: { kind: "course", courseId: "nije-uuid" } }))).toEqual(["audience"]);
    expect(draftProblems(draft({ title: "a\u0000b" }))).toEqual(["characters"]);
    expect(draftProblems(draft({ body: "a\uD800b" }))).toEqual(["characters"]);
  });
});

describe("sendAnnouncement", () => {
  it("posts the trimmed notice once, with the audience's own fields, and returns what the server counted", async () => {
    const fetchImpl = reply(200, SENT);
    const out = await sendAnnouncement(draft({ audience: { kind: "course", courseId: COURSE }, title: " Naslov ", body: " Tekst " }), { baseUrl: BASE, fetchImpl });
    expect(out).toEqual({ kind: "sent", sent: SENT });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(String(url)).toBe(`${BASE}/api/v1/institution/admin/announcements`);
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual({ audience: "course", courseId: COURSE, title: "Naslov", body: "Tekst", requestKey: expect.stringMatching(/^[0-9a-f-]{36}$/) });
  });

  it("sends a study year as a number and no course field", async () => {
    const fetchImpl = reply(200, SENT);
    await sendAnnouncement(draft({ audience: { kind: "study_year", studyYear: 3 } }), { baseUrl: BASE, fetchImpl });
    expect(JSON.parse(String(fetchImpl.mock.calls[0]![1]?.body))).toEqual({ audience: "study_year", studyYear: 3, title: "Ogledna obavijest", body: "Tekst za probu.", requestKey: expect.stringMatching(/^[0-9a-f-]{36}$/) });
  });

  it("sends nothing for a draft the contract would refuse", async () => {
    const fetchImpl = reply(200, SENT);
    expect(await sendAnnouncement(draft({ title: "" }), { baseUrl: BASE, fetchImpl })).toEqual({ kind: "invalid" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("maps 401, 403 and 422 to their own answers", async () => {
    expect(await sendAnnouncement(draft(), { baseUrl: BASE, fetchImpl: reply(401, error("unauthorized", 401)) })).toEqual({ kind: "signedOut" });
    expect(await sendAnnouncement(draft(), { baseUrl: BASE, fetchImpl: reply(403, error("forbidden", 403)) })).toEqual({ kind: "denied" });
    expect(await sendAnnouncement(draft(), { baseUrl: BASE, fetchImpl: reply(422, error("invalid_input", 422)) })).toEqual({ kind: "invalid" });
  });

  it("marks a 401 or 403 that follows an unproven answer, and keeps the key", async () => {
    const same = draft({ title: "Istekla prijava" });
    const keys: string[] = [];
    const run = async (fetchImpl: ReturnType<typeof reply>) => {
      const outcome = await sendAnnouncement(same, { baseUrl: BASE, fetchImpl });
      keys.push((JSON.parse(String(fetchImpl.mock.calls[0]![1]?.body)) as { requestKey: string }).requestKey);
      return outcome;
    };
    await run(reply(503, error("unavailable", 503)));
    expect(await run(reply(401, error("unauthorized", 401)))).toEqual({ kind: "signedOut", unconfirmed: true });
    expect(await run(reply(403, error("forbidden", 403)))).toEqual({ kind: "denied", unconfirmed: true });
    expect(await run(reply(200, SENT))).toMatchObject({ kind: "sent" });
    expect(new Set(keys).size).toBe(1);
  });

  it.each([[413, "payload_too_large"], [422, "invalid_input"]])("marks a %i that follows an unproven answer", async (status, code) => {
    const same = draft({ title: `Odbijeno ${status}` });
    await sendAnnouncement(same, { baseUrl: BASE, fetchImpl: reply(503, error("unavailable", 503)) });
    expect(await sendAnnouncement(same, { baseUrl: BASE, fetchImpl: reply(status, error(code, status)) })).toEqual({ kind: "invalid", unconfirmed: true });
  });

  it("passes on that the number of e-mails is not known", async () => {
    const sent = { ...SENT, emailSentCount: 0, emailCountUnknown: true };
    expect(await sendAnnouncement(draft({ title: "Nepoznat broj" }), { baseUrl: BASE, fetchImpl: reply(200, sent) })).toEqual({ kind: "sent", sent });
  });

  it("an answer about a notice already on the page is a repeat: the notice goes once more, with a new key", async () => {
    const second = { ...SENT, announcementId: "22222222-2222-4222-8222-222222222223" };
    const answers = [SENT, second];
    const fetchImpl = vi.fn(async (_url: URL | RequestInfo, _init?: RequestInit) => new Response(JSON.stringify(answers.shift()), { status: 200, headers: { "content-type": "application/json" } }));
    expect(await sendAnnouncement(draft({ title: "Ponovljena" }), { baseUrl: BASE, fetchImpl }, new Set([SENT.announcementId]))).toEqual({ kind: "sent", sent: second });
    const keys = fetchImpl.mock.calls.map((c) => (JSON.parse(String(c[1]?.body)) as { requestKey: string }).requestKey);
    expect(new Set(keys).size).toBe(2);
  });

  it("does not claim a send it cannot prove: 503, 404, a thrown transport and a body outside the contract are unknown, and none is retried", async () => {
    for (const fetchImpl of [reply(503, error("unavailable", 503)), reply(404, error("not_found", 404)), reply(200, { announcementId: "x" }), vi.fn(async () => { throw new Error("offline"); })]) {
      expect(await sendAnnouncement(draft(), { baseUrl: BASE, fetchImpl })).toEqual({ kind: "unknown" });
      expect(fetchImpl).toHaveBeenCalledTimes(1);
    }
  });

  it("sent again after an unproven answer the same notice repeats its key; a changed or a sent one takes a new key", async () => {
    const keyOf = async (over: Partial<Draft>, fetchImpl: ReturnType<typeof reply>) => {
      await sendAnnouncement(draft(over), { baseUrl: BASE, fetchImpl });
      return (JSON.parse(String(fetchImpl.mock.calls[0]![1]?.body)) as { requestKey: string }).requestKey;
    };
    const first = await keyOf({ title: "Ključ" }, reply(503, error("unavailable", 503)));
    expect(await keyOf({ title: "Ključ" }, reply(200, { announcementId: "x" }))).toBe(first);
    const changed = await keyOf({ title: "Ključ, ispravak" }, reply(503, error("unavailable", 503)));
    expect(changed).not.toBe(first);
    expect(await keyOf({ title: "Ključ, ispravak" }, reply(200, SENT))).toBe(changed);
    expect(await keyOf({ title: "Ključ, ispravak" }, reply(200, SENT))).not.toBe(changed);
  });
});
