import { describe, expect, it, vi } from "vitest";

import { fakeDirectEditPort } from "../../student/direct-edit-setting/fake-port";
import { ANCHOR, edit } from "./fake-port";
import { TEACHER_EDIT_WRITABLE, teacherEditPort } from "./port";

const baseUrl = "https://ductura.example.invalid";
const documentId = "22222222-2222-4222-8222-222222222222";
const suggestionId = "33333333-3333-4333-8333-333333333333";
const hash = "a".repeat(64);
const answering = (body: unknown, status = 200) => vi.fn<typeof fetch>(async () => Response.json(body, { status }));

describe("teacherEditPort (PM2-R04, ARH-E6)", () => {
  it("stays switched off until the student's editor applies a sent edit", () => {
    expect(TEACHER_EDIT_WRITABLE).toBe(false);
  });

  it("is a DirectEditPort, so the fake stands in for it in the tests", () => {
    expect(Object.keys(teacherEditPort()).sort()).toEqual(["list", "read", "submitEdit", "write"]);
    expect(typeof fakeDirectEditPort().read).toBe("function");
  });

  it("sends the edit once as a suggestion and never writes the work itself", async () => {
    const fetchImpl = answering({ suggestionId, baseHash: hash });
    await expect(teacherEditPort({ baseUrl, fetchImpl }).submitEdit(documentId, edit("novi dio")))
      .resolves.toEqual({ kind: "sent", id: suggestionId });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(String(url)).toMatch(/\/suggestions$/);
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual({ documentId, anchor: ANCHOR, text: "novi dio" });
  });

  it.each([
    [401, "unauthorized", "signedOut"],
    [403, "forbidden", "noAccess"],
    [404, "not_found", "noAccess"],
    [409, "conflict", "stale"],
    [422, "invalid_input", "rejected"],
    [503, "unavailable", "unknown"],
  ])("%i %s is %s, after a single request", async (status, code, kind) => {
    const fetchImpl = answering({ code }, status);
    await expect(teacherEditPort({ baseUrl, fetchImpl }).submitEdit(documentId, edit("novi dio"))).resolves.toEqual({ kind });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("a cut connection or an answer outside the contract is unknown, never not sent", async () => {
    const cut = vi.fn<typeof fetch>(async () => { throw new TypeError("mreža"); });
    await expect(teacherEditPort({ baseUrl, fetchImpl: cut }).submitEdit(documentId, edit("x"))).resolves.toEqual({ kind: "unknown" });
    expect(cut).toHaveBeenCalledTimes(1);
    await expect(teacherEditPort({ baseUrl, fetchImpl: answering({ ok: true }) }).submitEdit(documentId, edit("x")))
      .resolves.toEqual({ kind: "unknown" });
    await expect(teacherEditPort({ baseUrl, fetchImpl: answering({ code: "nepoznato" }, 404) }).submitEdit(documentId, edit("x")))
      .resolves.toEqual({ kind: "unknown" });
  });

  it("reads the list of suggestions, and never takes a failed read for an empty list", async () => {
    const row = { suggestionId, anchor: ANCHOR, text: "novi dio", state: "pending", isOwn: true, baseHash: hash, createdWindow: "2026-12-22T10:00:00.000Z", decidedWindow: null };
    await expect(teacherEditPort({ baseUrl, fetchImpl: answering({ suggestions: [row] }) }).list(documentId))
      .resolves.toEqual({ kind: "ready", rows: [{ id: suggestionId, anchor: ANCHOR, text: "novi dio", state: "pending", own: true }] });
    await expect(teacherEditPort({ baseUrl, fetchImpl: answering({ code: "unauthorized" }, 401) }).list(documentId)).resolves.toEqual({ kind: "signedOut" });
    await expect(teacherEditPort({ baseUrl, fetchImpl: answering({ code: "unavailable" }, 503) }).list(documentId)).resolves.toEqual({ kind: "unavailable" });
  });
});
