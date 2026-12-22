import { describe, expect, it } from "vitest";

import { commentBankPortFor, draftCommentsPortFor } from "./port";
import { fakeCommentBankPort } from "./fake-port";
import { publishDraftGroup, publishMessage, recordUse, removeBankEntry, saveBankEntry, saveDraftComment, updateBankEntry, visibleToStudent } from "./model";

const WORK = "d1";
const C1 = "3c9f0a1e-7b2d-4e5f-8a6b-1c2d3e4f5a60";
const T1 = "3c9f0a1e-7b2d-4e5f-8a6b-1c2d3e4f5a61";
const ANCHOR = { nodeId: "3c9f0a1e-7b2d-4e5f-8a6b-1c2d3e4f5a62", quote: "ogledni navod", prefix: "", suffix: "", startHint: 0, endHint: 16 };

type Answer = { ok: true; status: number; body: unknown } | { ok: false; status: number; reason?: string };
const stub = (routes: Record<string, (input: { body?: unknown }) => Answer>, log: string[] = []) =>
  (async (id: string, input: { body?: unknown }) => {
    log.push(id);
    const route = routes[id];
    if (!route) throw new Error(`no route ${id}`);
    return route(input);
  }) as never;
const drafts = (list: { threadId: string; commentId: string; text: string }[]) =>
  ({ ok: true, status: 200, body: { drafts: list.map((d) => ({ ...d, position: 1, anchor: null, state: "open", createdWindow: "2026-11-23T10:00:00.000Z" })) } }) as Answer;

describe("draft comments port (WEB-1704)", () => {
  it("lists drafts as drafts, which the student's list never holds", async () => {
    const port = draftCommentsPortFor(() => stub({ "work.comment-drafts.get": () => drafts([{ threadId: T1, commentId: C1, text: "Skica" }]) }));
    const read = await port.listDrafts(WORK);
    if (read.kind !== "ready") throw new Error("expected drafts");
    expect(read.drafts.map((d) => [d.id, d.state])).toEqual([[C1, "draft"]]);
    expect(visibleToStudent(read.drafts)).toEqual([]);
  });

  it("saves only with an anchor and shows the draft the server holds", async () => {
    const log: string[] = [];
    const port = draftCommentsPortFor(() => stub({
      "work.comment-drafts.post": () => ({ ok: true, status: 201, body: { threadId: T1 } }),
      "work.comment-drafts.get": () => drafts([{ threadId: T1, commentId: C1, text: "Skica" }]),
    }, log));
    expect(await saveDraftComment(port, WORK, "Skica")).toEqual({ kind: "rejected" });
    expect(log).toEqual([]);
    const saved = await saveDraftComment(port, WORK, "Skica", ANCHOR);
    expect(saved).toMatchObject({ kind: "saved", draft: { id: C1, state: "draft" } });
  });

  it("is unknown when the server does not list the saved draft", async () => {
    const port = draftCommentsPortFor(() => stub({
      "work.comment-drafts.post": () => ({ ok: true, status: 201, body: { threadId: T1 } }),
      "work.comment-drafts.get": () => drafts([]),
    }));
    expect(await saveDraftComment(port, WORK, "Skica", ANCHOR)).toEqual({ kind: "unknown" });
  });

  it("publishes exactly the drafts the teacher saw through publish-selected", async () => {
    const log: string[] = [];
    const sent: unknown[] = [];
    const port = draftCommentsPortFor(() => stub({
      "work.comments.publish-selected.post": (input) => { sent.push(input.body); return { ok: true, status: 200, body: { published: 2 } }; },
    }, log));
    expect(await publishDraftGroup(port, WORK, [C1, T1])).toEqual({ kind: "published", ids: [C1, T1] });
    expect(log).toEqual(["work.comments.publish-selected.post"]);
    expect(sent).toEqual([{ draftIds: [C1, T1] }]);
  });

  it("counts a publication only when the answer matches the drafts sent (B-6)", async () => {
    const answer = (published: number) => draftCommentsPortFor(() => stub({
      "work.comments.publish-selected.post": () => ({ ok: true, status: 200, body: { published } }),
    }));
    expect(await publishDraftGroup(answer(2), WORK, ["a", "b"])).toEqual({ kind: "published", ids: ["a", "b"] });
    expect(await publishDraftGroup(answer(3), WORK, ["a", "b"])).toEqual({ kind: "unknown" });
    expect(await publishDraftGroup(answer(1), WORK, ["a", "b"])).toEqual({ kind: "unknown" });
  });

  it("reports 409 as changed drafts with nothing published", async () => {
    const port = draftCommentsPortFor(() => stub({ "work.comments.publish-selected.post": () => ({ ok: false, status: 409 }) }));
    const result = await publishDraftGroup(port, WORK, ["a"]);
    expect(result).toEqual({ kind: "changed" });
    expect(publishMessage(result)).toBe("Skice su se u međuvremenu promijenile. Osvježite popis.");
  });

  it("maps the other refusals as before: 401 signed out, 4xx rejected, 5xx unknown", async () => {
    const status = (code: number) => draftCommentsPortFor(() => stub({ "work.comments.publish-selected.post": () => ({ ok: false, status: code }) }));
    expect(await publishDraftGroup(status(401), WORK, ["a"])).toEqual({ kind: "signedOut" });
    expect(await publishDraftGroup(status(403), WORK, ["a"])).toEqual({ kind: "rejected" });
    expect(await publishDraftGroup(status(404), WORK, ["a"])).toEqual({ kind: "rejected" });
    expect(await publishDraftGroup(status(422), WORK, ["a"])).toEqual({ kind: "rejected" });
    expect(await publishDraftGroup(status(503), WORK, ["a"])).toEqual({ kind: "unknown" });
  });
});

describe("comment bank port (WEB-1704)", () => {
  it("reads the bank with its kind as the title", async () => {
    const port = commentBankPortFor(() => stub({
      "teacher.comment-bank.get": () => ({ ok: true, status: 200, body: { entries: [{ id: C1, kind: "must", text: "Navedite izvor.", createdAt: "2026-11-23T10:00:00.000Z" }] } }),
    }));
    expect(await port.read()).toEqual({ kind: "ready", entries: [{ id: C1, kind: "must", title: "Obavezno", label: null, category: null, body: "Navedite izvor." }] });
  });

  it("removes an entry only on the server's confirmation", async () => {
    const answer = (status: number) => commentBankPortFor(() => stub({
      "teacher.comment-bank.delete": () => (status === 204 ? { ok: true, status, body: undefined } : { ok: false, status }),
    }));
    expect(await removeBankEntry(answer(204), C1)).toEqual({ kind: "removed" });
    expect(await removeBankEntry(answer(503), C1)).toEqual({ kind: "unknown" });
    expect(await removeBankEntry(answer(404), C1)).toEqual({ kind: "rejected" });
  });

  it("reads the teacher's label of an entry", async () => {
    const port = commentBankPortFor(() => stub({
      "teacher.comment-bank.get": () => ({ ok: true, status: 200, body: { entries: [{ id: C1, kind: "q", text: "Zašto?", label: "Pitanje o izvoru", createdAt: "2026-11-23T10:00:00.000Z" }] } }),
    }));
    expect(await port.read()).toMatchObject({ entries: [{ kind: "q", label: "Pitanje o izvoru" }] });
  });

  it("keeps a category on read, rejects unknown values and sends it on creation and removal", async () => {
    const sent: unknown[] = [];
    let category = "language";
    const port = commentBankPortFor(() => stub({
      "teacher.comment-bank.get": () => ({ ok: true, status: 200, body: { entries: [{ id: C1, kind: "q", text: "Zašto?", category }] } }),
      "teacher.comment-bank.post": ({ body }) => { sent.push(body); return { ok: true, status: 201, body: { id: C1 } }; },
      "teacher.comment-bank-entry.put": ({ body }) => { sent.push(body); return { ok: true, status: 204, body: undefined }; },
    }));
    expect(await port.read()).toMatchObject({ entries: [{ category: "language" }] });
    category = "not-known";
    expect(await port.read()).toEqual({ kind: "unavailable" });
    const input = { text: "Zašto?", kind: "q", label: null, category: "citation" } as const;
    expect(await saveBankEntry(port, input)).toMatchObject({ kind: "saved", entry: { category: "citation" } });
    expect(await updateBankEntry(port, C1, { ...input, category: null })).toMatchObject({ kind: "updated", entry: { category: null } });
    expect(sent).toEqual([input, { ...input, category: null }]);
  });

  it("sends an edited entry through the PUT route and shows it only after 204", async () => {
    const sent: unknown[] = [];
    const answer = (status: number) => commentBankPortFor(() => stub({
      "teacher.comment-bank-entry.put": (input) => { sent.push(input.body); return status === 204 ? { ok: true, status, body: undefined } : { ok: false, status }; },
    }));
    const input = { text: "Novi tekst", kind: "praise", label: "Pohvala", category: "content" } as const;
    expect(await updateBankEntry(answer(204), C1, input)).toEqual({
      kind: "updated", entry: { id: C1, kind: "praise", title: "Pohvala", label: "Pohvala", category: "content", body: "Novi tekst" },
    });
    expect(sent).toEqual([{ text: "Novi tekst", kind: "praise", label: "Pohvala", category: "content" }]);
    expect(await updateBankEntry(answer(503), C1, input)).toEqual({ kind: "unknown" });
    expect(await updateBankEntry(answer(422), C1, input)).toEqual({ kind: "rejected" });
    expect(await updateBankEntry(answer(401), C1, input)).toEqual({ kind: "signedOut" });
  });

  it("treats another teacher's or a missing entry (404) as gone, never as updated", async () => {
    const port = commentBankPortFor(() => stub({ "teacher.comment-bank-entry.put": () => ({ ok: false, status: 404 }) }));
    expect(await updateBankEntry(port, C1, { text: "Tekst", kind: "sugg", label: null, category: null })).toEqual({ kind: "gone" });
  });

  it("sends nothing for a bad input (blank text, long text, long or control label)", async () => {
    const log: string[] = [];
    const port = commentBankPortFor(() => stub({
      "teacher.comment-bank.post": () => ({ ok: true, status: 201, body: { id: C1, createdAt: "2026-11-23T10:00:00.000Z" } }),
      "teacher.comment-bank-entry.put": () => ({ ok: true, status: 204, body: undefined }),
    }, log));
    for (const input of [
      { text: "   ", kind: "must", label: null, category: null },
      { text: "a".repeat(2001), kind: "must", label: null, category: null },
      { text: "Tekst", kind: "must", label: "x".repeat(41), category: null },
      { text: "Tekst", kind: "must", label: "a\u0007b", category: null },
    ] as const) {
      expect(await saveBankEntry(port, input)).toEqual({ kind: "rejected" });
      expect(await updateBankEntry(port, C1, input)).toEqual({ kind: "rejected" });
    }
    expect(log).toEqual([]);
  });

  it("reads a 422 on a valid input as a full bank, other refusals as before", async () => {
    const answer = (status: number) => commentBankPortFor(() => stub({ "teacher.comment-bank.post": () => ({ ok: false, status }) }));
    const input = { text: "Tekst", kind: "sugg", label: null, category: null } as const;
    expect(await saveBankEntry(answer(422), input)).toEqual({ kind: "full" });
    expect(await saveBankEntry(answer(401), input)).toEqual({ kind: "signedOut" });
    expect(await saveBankEntry(answer(403), input)).toEqual({ kind: "rejected" });
    expect(await saveBankEntry(answer(503), input)).toEqual({ kind: "unknown" });
  });

  it("reads the reason course_not_taught as a refused course, never as a full bank", async () => {
    const refusal = () => ({ ok: false, status: 422, reason: "course_not_taught" }) as const;
    const port = commentBankPortFor(() => stub({ "teacher.comment-bank.post": refusal, "teacher.comment-bank-entry.put": refusal }));
    const input = { text: "Tekst", kind: "sugg", label: null, category: null, sharedCourseId: T1 } as const;
    expect(await saveBankEntry(port, input)).toEqual({ kind: "courseNotTaught" });
    expect(await updateBankEntry(port, C1, input)).toEqual({ kind: "courseNotTaught" });
  });

  it("saves a new entry as the server named it, and is unknown when the answer names none", async () => {
    const good = commentBankPortFor(() => stub({ "teacher.comment-bank.post": () => ({ ok: true, status: 201, body: { id: C1, createdAt: "2026-11-23T10:00:00.000Z" } }) }));
    expect(await saveBankEntry(good, { text: "Tekst", kind: "sugg", label: null, category: null })).toEqual({
      kind: "saved", entry: { id: C1, kind: "sugg", title: "Prijedlog", label: null, category: null, body: "Tekst" },
    });
    const empty = commentBankPortFor(() => stub({ "teacher.comment-bank.post": () => ({ ok: true, status: 201, body: {} }) }));
    expect(await saveBankEntry(empty, { text: "Tekst", kind: "sugg", label: null, category: null })).toEqual({ kind: "unknown" });
  });

  it("reads sharing and ownership only when the server answers with them (ARH-E7)", async () => {
    const entry = { id: C1, kind: "must", text: "Navedite izvor." };
    const read = (extra: object) => commentBankPortFor(() => stub({
      "teacher.comment-bank.get": () => ({ ok: true, status: 200, body: { entries: [{ ...entry, ...extra }] } }),
    })).read();
    expect(await read({ sharedCourseId: T1, mine: false })).toMatchObject({ entries: [{ sharedCourseId: T1, mine: false }] });
    expect(await read({ sharedCourseId: null, mine: true })).toMatchObject({ entries: [{ sharedCourseId: null, mine: true }] });
    const before = await read({});
    if (before.kind !== "ready") throw new Error("expected the bank");
    expect(Object.keys(before.entries[0]!)).not.toEqual(expect.arrayContaining(["sharedCourseId"]));
    expect(Object.keys(before.entries[0]!)).not.toEqual(expect.arrayContaining(["mine"]));
  });

  it("sends the course, null to stop sharing, and no key when sharing was not named", async () => {
    const sent: unknown[] = [];
    const port = commentBankPortFor(() => stub({
      "teacher.comment-bank.post": ({ body }) => { sent.push(body); return { ok: true, status: 201, body: { id: C1 } }; },
      "teacher.comment-bank-entry.put": ({ body }) => { sent.push(body); return { ok: true, status: 204, body: undefined }; },
    }));
    const input = { text: "Tekst", kind: "sugg", label: null, category: null } as const;
    expect(await saveBankEntry(port, { ...input, sharedCourseId: T1 })).toMatchObject({ kind: "saved", entry: { sharedCourseId: T1 } });
    expect(await updateBankEntry(port, C1, { ...input, sharedCourseId: null })).toMatchObject({ kind: "updated", entry: { sharedCourseId: null } });
    await updateBankEntry(port, C1, input);
    expect(sent).toStrictEqual([{ ...input, sharedCourseId: T1 }, { ...input, sharedCourseId: null }, input]);
  });

  it("names the teacher's courses with their year, and is unavailable when they cannot be read", async () => {
    const good = commentBankPortFor(() => stub({
      "teacher.courses.get": () => ({ ok: true, status: 200, body: { courses: [{ id: T1, name: "Ogledni kolegij", academicYear: "2026./2027." }] } }),
    }));
    expect(await good.courses?.()).toEqual({ kind: "ready", courses: [{ id: T1, label: "Ogledni kolegij (2026./2027.)" }] });
    const refused = commentBankPortFor(() => stub({ "teacher.courses.get": () => ({ ok: false, status: 503 }) }));
    expect(await refused.courses?.()).toEqual({ kind: "unavailable" });
    expect(await commentBankPortFor(() => stub({})).courses?.()).toEqual({ kind: "unavailable" });
  });
});

describe("a use of a bank entry (ARH-E7)", () => {
  it("is counted by one bodyless call that names the entry", async () => {
    const calls: unknown[] = [];
    const port = commentBankPortFor(() => (async (id: string, input: unknown) => {
      calls.push([id, input]);
      return { ok: true, status: 200, body: { id: C1, useCount: 1, lastUsedAt: null } };
    }) as never);
    await port.used!(C1);
    expect(calls).toEqual([["teacher.comment-bank-use.post", { params: { entryId: C1 }, query: undefined, body: undefined }]]);
  });

  it("never fails and is not sent again when the server refuses or cannot be reached", async () => {
    for (const status of [401, 404, 429, 503]) {
      const log: string[] = [];
      const port = commentBankPortFor(() => stub({ "teacher.comment-bank-use.post": () => ({ ok: false, status }) }, log));
      await expect(port.used!(C1)).resolves.toBeUndefined();
      expect(log).toHaveLength(1);
    }
    await expect(commentBankPortFor(() => stub({})).used!(C1)).resolves.toBeUndefined();
  });

  it("does not reach the caller when a port has no counting, throws or rejects", async () => {
    const base = fakeCommentBankPort();
    expect(() => recordUse(base, C1)).not.toThrow();
    expect(() => recordUse({ ...base, used: () => { throw new Error("no") } }, C1)).not.toThrow();
    expect(() => recordUse({ ...base, used: () => Promise.reject(new Error("no")) }, C1)).not.toThrow();
    await new Promise((done) => setTimeout(done));
  });
});
