// NF-N-OBJAVA-WEB: the draft's rules and the port's outcomes. Invented data only.
import { beforeEach, describe, expect, it, vi } from "vitest";

const { api, lift } = vi.hoisted(() => ({ api: vi.fn(), lift: { fail: false } }));
vi.mock("../../../../../../../src/client/api", async (original) => ({ ...(await original<object>()), createApi: () => (...args: unknown[]) => { if (lift.fail) throw new Error("mreža"); return api(...args); } }));
import { bodyOf, EMPTY_DRAFT, problemOf, releasePosted, serverPort, sortedGroups } from "./model";

const COURSE = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0e10";
const GROUP = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0e11";
const ROW = {
  announcementId: "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0e01", groupId: null, title: "Naslov", body: "Tekst", authorId: "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0e20",
  correctsId: null, createdAt: "2026-12-01T09:00:00.000Z",
};
const draft = { title: "Naslov", body: "Tekst", groupId: "" };

describe("problemOf", () => {
  it("accepts a plain draft", () => expect(problemOf(draft)).toBeNull());
  it("asks for a title and a text, spaces alone are nothing", () => {
    expect(problemOf(EMPTY_DRAFT)).toBe("needTitle");
    expect(problemOf({ ...draft, title: "   " })).toBe("needTitle");
    expect(problemOf({ ...draft, body: " \n " })).toBe("needBody");
  });
  it("holds the contract's bounds at the edge", () => {
    expect(problemOf({ ...draft, title: "a".repeat(120) })).toBeNull();
    expect(problemOf({ ...draft, title: "a".repeat(121) })).toBe("titleTooLong");
    expect(problemOf({ ...draft, body: "a".repeat(4000) })).toBeNull();
    expect(problemOf({ ...draft, body: "a".repeat(4001) })).toBe("bodyTooLong");
  });
  it("refuses NUL and a lone surrogate, which the contract refuses too", () => {
    expect(problemOf({ ...draft, title: "a\u0000b" })).toBe("badChars");
    expect(problemOf({ ...draft, body: "a\uD800b" })).toBe("badChars");
    expect(problemOf({ ...draft, body: "smajlić 😀" })).toBeNull();
  });
  it("on a group's page a group must be chosen", () => {
    expect(problemOf(draft, true)).toBe("needGroup");
    expect(problemOf({ ...draft, groupId: GROUP }, true)).toBeNull();
  });
});

describe("bodyOf", () => {
  it("trims, and the whole course carries no groupId", () => {
    expect(bodyOf({ title: "  Naslov ", body: " Tekst\n", groupId: "" })).toEqual({ title: "Naslov", body: "Tekst" });
    expect(bodyOf({ ...draft, groupId: GROUP })).toEqual({ ...draft, groupId: GROUP });
  });
});

describe("sortedGroups", () => {
  it("is alphabetical in Croatian order", () => {
    expect(sortedGroups([{ id: "1", name: "Grupa Ž" }, { id: "2", name: "Grupa Č" }, { id: "3", name: "Grupa A" }]).map((g) => g.name)).toEqual(["Grupa A", "Grupa Č", "Grupa Ž"]);
  });
});

describe("serverPort.post", () => {
  beforeEach(() => { api.mockReset(); lift.fail = false; });
  it("is posted only on a 201 that carries the announcement", async () => {
    api.mockResolvedValue({ ok: true, status: 201, body: { announcement: ROW } });
    const out = await serverPort.post(COURSE, draft);
    expect(out.kind).toBe("posted");
    expect(api).toHaveBeenCalledWith("teacher.course-announcements.post", { params: { courseId: COURSE }, query: undefined, body: { title: "Naslov", body: "Tekst", requestKey: expect.stringMatching(/^[0-9a-f-]{36}$/) } });
  });
  it("a success without a provable body is unknown, not posted", async () => {
    api.mockResolvedValue({ ok: true, status: 201, body: {} });
    expect((await serverPort.post(COURSE, draft)).kind).toBe("unknown");
  });
  it.each([[401, "signedOut"], [403, "forbidden"], [404, "notFound"], [422, "invalid"], [413, "invalid"], [500, "unknown"], [409, "unknown"]])("status %i is %s", async (status, kind) => {
    api.mockResolvedValue({ ok: false, status });
    expect((await serverPort.post(COURSE, draft)).kind).toBe(kind);
  });
  it.each([[401, "signedOut"], [403, "forbidden"], [404, "notFound"], [413, "invalid"], [422, "invalid"]])("status %i after an unproven answer is marked", async (status, kind) => {
    const text = { ...draft, title: `Nepoznat ishod ${status}` };
    api.mockResolvedValue({ ok: false, status });
    expect(await serverPort.post(COURSE, text)).toEqual({ kind });
    api.mockResolvedValue({ ok: false, status: 503 });
    await serverPort.post(COURSE, text);
    api.mockResolvedValue({ ok: false, status });
    expect(await serverPort.post(COURSE, text)).toEqual({ kind, unconfirmed: true });
  });
  it("the same text repeats its key until the post is proven; another text or group takes a new one", async () => {
    const keyOf = async (over: Partial<typeof draft>, answer: unknown) => {
      api.mockReset().mockResolvedValue(answer);
      await serverPort.post(COURSE, { ...draft, title: "Ključ", ...over });
      return (api.mock.calls[0]![1] as { body: { requestKey: string } }).body.requestKey;
    };
    const posted = { ok: true, status: 201, body: { announcement: ROW } };
    const first = await keyOf({}, { ok: false, status: 503 });
    expect(await keyOf({}, { ok: true, status: 201, body: {} })).toBe(first);
    expect(await keyOf({}, posted)).toBe(first);
    const next = await keyOf({}, { ok: false, status: 503 });
    expect(next).not.toBe(first);
    expect(await keyOf({ groupId: GROUP }, { ok: false, status: 503 })).not.toBe(next);
  });
  it("an answer about a notice already on the list is a repeat: the notice goes once more, with a new key", async () => {
    const second = { ...ROW, announcementId: "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0e02" };
    api.mockReset().mockResolvedValueOnce({ ok: true, status: 201, body: { announcement: ROW } }).mockResolvedValueOnce({ ok: true, status: 201, body: { announcement: second } });
    expect(await serverPort.post(COURSE, draft, new Set([ROW.announcementId]))).toMatchObject({ kind: "posted", announcement: { announcementId: second.announcementId } });
    const [one, two] = api.mock.calls.map((c) => (c[1] as { body: { requestKey: string } }).body.requestKey);
    expect(api).toHaveBeenCalledTimes(2);
    expect(two).not.toBe(one);
  });
  it("a lost notice that the list shows is settled, one that is not there keeps its key", async () => {
    const same = { ...draft, title: "Izgubljena" };
    const key = async () => {
      api.mockReset().mockResolvedValue({ ok: false, status: 503 });
      await serverPort.post(COURSE, same, new Set());
      return (api.mock.calls[0]![1] as { body: { requestKey: string } }).body.requestKey;
    };
    const first = await key();
    releasePosted(COURSE, [ROW as never]);
    expect(await key()).toBe(first);
    releasePosted(COURSE, [{ ...ROW, title: "Izgubljena" } as never]);
    expect(await key()).not.toBe(first);
  });
  it("a throw is unknown", async () => {
    lift.fail = true;
    expect((await serverPort.post(COURSE, draft)).kind).toBe("unknown");
    expect(api).not.toHaveBeenCalled();
  });
});

describe("serverPort.groups", () => {
  beforeEach(() => { api.mockReset(); lift.fail = false; });
  it("gives the groups, and null when they cannot be read", async () => {
    api.mockResolvedValue({ ok: true, status: 200, body: { groups: [{ id: GROUP.toUpperCase(), name: "Grupa 1", teachers: [], students: 0 }, { id: "krivo", name: "x", teachers: [], students: 0 }] } });
    expect(await serverPort.groups(COURSE)).toEqual([{ id: GROUP, name: "Grupa 1" }]);
    api.mockResolvedValue({ ok: false, status: 403 });
    expect(await serverPort.groups(COURSE)).toBeNull();
    lift.fail = true;
    expect(await serverPort.groups(COURSE)).toBeNull();
  });
});
