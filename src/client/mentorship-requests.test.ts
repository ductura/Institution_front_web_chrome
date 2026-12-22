// WEB-30 (N-16, B-6), LOK-WEB-5: mentorship requests for the teacher in the
// server's shape (openapi v1). All data is invented.
import { describe, expect, it } from "vitest";
import type { ApiResult, Input } from "./api";
import {
  decideMentorshipRequest, decisionSendable, readMentorshipRequests, REASON_MAX, type MentorshipCall,
} from "./mentorship-requests";

const REQUEST = "2d8b3e4a-6c7f-4a01-9c3d-4e5f6a7b8c9d";
const OTHER = "3e9c4f5b-7d80-4b12-8d4e-5f6a7b8c9d0e";
// As the server sends it, and as the client gives it to the page.
const request = {
  requestId: REQUEST, student: { givenName: "Iva", familyName: "Ogledna" },
  workType: "bachelor_thesis", requestedAt: "2026-11-10T08:00:00Z",
};
const shown = { requestId: REQUEST, studentName: "Iva Ogledna", workType: "bachelor_thesis", requestedAt: "2026-11-10T08:00:00Z" };
const NO_INPUT = { params: undefined, query: undefined };

function answer(status: number, body: unknown, calls: Parameters<MentorshipCall>[] = []): MentorshipCall {
  return async <Id extends Parameters<MentorshipCall>[0]>(...call: [Id, Input<Id>]) => {
    calls.push(call);
    return (status < 400 ? { ok: true, status, body } : { ok: false, status, code: "x" }) as ApiResult<Id>;
  };
}

const nepoznato = { kind: "nepoznato" };

describe("readMentorshipRequests", () => {
  it("one call; the student's two names become one, an unnamed one stays null; an empty list is empty", async () => {
    const calls: Parameters<MentorshipCall>[] = [];
    const nameless = { ...request, requestId: OTHER, student: null };
    expect(await readMentorshipRequests(answer(200, { requests: [request, nameless] }, calls)))
      .toEqual({ kind: "ready", requests: [shown, { ...shown, requestId: OTHER, studentName: null }] });
    expect(calls).toEqual([["teacher.mentorship-requests.get", NO_INPUT]]);
    expect(await readMentorshipRequests(answer(200, { requests: [] }))).toEqual({ kind: "ready", requests: [] });
  });

  it.each([
    ["an unknown field on the list", { requests: [], more: true }],
    ["an unknown field on a request", { requests: [{ ...request, email: "iva@example.invalid" }] }],
    ["an unknown work type", { requests: [{ ...request, workType: "short_paper" }] }],
    ["a seminar paper (not a server work type)", { requests: [{ ...request, workType: "seminar_paper" }] }],
    ["the old flat name with a title", { requests: [shown] }],
    ["a student without a family name", { requests: [{ ...request, student: { givenName: "Iva" } }] }],
    ["a time that is not a date", { requests: [{ ...request, requestedAt: "jučer" }] }],
    ["the same request twice", { requests: [request, request] }],
  ])("%s is nepoznato, never shown", async (_name, body) => {
    expect(await readMentorshipRequests(answer(200, body))).toEqual(nepoznato);
  });

  it("401 ends the session; other failures and a broken connection are nepoznato, never an empty list", async () => {
    expect(await readMentorshipRequests(answer(401, null))).toEqual({ kind: "session-expired" });
    for (const status of [403, 404, 408, 503]) expect(await readMentorshipRequests(answer(status, null))).toEqual(nepoznato);
    expect(await readMentorshipRequests(() => Promise.reject(new TypeError("Failed to fetch")))).toEqual(nepoznato);
  });
});

describe("decideMentorshipRequest (B-6, ARH-E2)", () => {
  const approved = { requestId: REQUEST, state: "approved", mentorshipId: OTHER };
  const declined = { requestId: REQUEST, state: "declined" };
  const inPath = { params: { requestId: REQUEST }, query: undefined };

  it("approve calls mentorship.request-approve.post with the id in the path and no body; odluceno only from the answer", async () => {
    const calls: Parameters<MentorshipCall>[] = [];
    const outcome = await decideMentorshipRequest(answer(200, approved, calls), { requestId: REQUEST, decision: "approve" });
    expect(calls).toEqual([["mentorship.request-approve.post", inPath]]);
    expect(outcome).toEqual({ kind: "odluceno", requestId: REQUEST, decision: "approve" });
  });

  it("decline calls mentorship.request-decline.post, with and without a reason up to 600 characters", async () => {
    const calls: Parameters<MentorshipCall>[] = [];
    const ok = answer(200, declined, calls);
    const reason = "r".repeat(REASON_MAX);
    expect(await decideMentorshipRequest(ok, { requestId: REQUEST, decision: "decline", reason }))
      .toEqual({ kind: "odluceno", requestId: REQUEST, decision: "decline" });
    expect(await decideMentorshipRequest(ok, { requestId: REQUEST, decision: "decline" }))
      .toEqual({ kind: "odluceno", requestId: REQUEST, decision: "decline" });
    expect(calls).toEqual([
      ["mentorship.request-decline.post", { ...inPath, body: { reason } }],
      ["mentorship.request-decline.post", { ...inPath, body: {} }],
    ]);
  });

  it("a retry after a broken connection sends the same key (the request id in the path); the repeated approval is the same success", async () => {
    const calls: Parameters<MentorshipCall>[] = [];
    let first = true;
    const flaky: MentorshipCall = async <Id extends Parameters<MentorshipCall>[0]>(...call: [Id, Input<Id>]) => {
      calls.push(call);
      if (first) { first = false; throw new TypeError("Failed to fetch"); }
      return { ok: true, status: 200, headers: {}, body: approved } as ApiResult<Id>;
    };
    const input = { requestId: REQUEST, decision: "approve" } as const;
    expect(await decideMentorshipRequest(flaky, input)).toEqual(nepoznato);
    expect(await decideMentorshipRequest(flaky, input)).toEqual({ kind: "odluceno", requestId: REQUEST, decision: "approve" });
    expect(calls).toEqual([["mentorship.request-approve.post", inPath], ["mentorship.request-approve.post", inPath]]);
  });

  it("never calls the old teacher decision route", async () => {
    const calls: Parameters<MentorshipCall>[] = [];
    await decideMentorshipRequest(answer(200, approved, calls), { requestId: REQUEST, decision: "approve" });
    await decideMentorshipRequest(answer(200, declined, calls), { requestId: REQUEST, decision: "decline", reason: "razlog" });
    expect(calls.map(([id]) => id)).not.toContain(["teacher", "mentorship-request-decision", "post"].join("."));
    expect(calls.every(([, input]) => !("requestId" in (input.body ?? {})) && !("decision" in (input.body ?? {})))).toBe(true);
  });

  it.each([
    ["a reason with approve", { requestId: REQUEST, decision: "approve", reason: "razlog" }],
    ["a reason over 600 characters", { requestId: REQUEST, decision: "decline", reason: "r".repeat(REASON_MAX + 1) }],
    ["a blank reason", { requestId: REQUEST, decision: "decline", reason: "   " }],
    ["an empty reason", { requestId: REQUEST, decision: "decline", reason: "" }],
    ["a malformed id", { requestId: "nije-id", decision: "approve" }],
    ["an unknown decision", { requestId: REQUEST, decision: "defer" }],
  ])("%s is not sent", async (_name, input) => {
    const calls: Parameters<MentorshipCall>[] = [];
    const typed = input as Parameters<typeof decideMentorshipRequest>[1];
    expect(decisionSendable(typed)).toBe(false);
    expect(await decideMentorshipRequest(answer(200, {}, calls), typed)).toEqual({ kind: "greska", code: "invalid" });
    expect(calls).toEqual([]);
  });

  it.each([
    ["the other state", { requestId: REQUEST, state: "declined" }],
    ["another request", { ...approved, requestId: OTHER }],
    ["an approval without a mentorship", { requestId: REQUEST, state: "approved" }],
    ["a malformed mentorship id", { ...approved, mentorshipId: "nije-id" }],
    ["the old answer with the decision", { decision: "approve", mentorshipId: OTHER }],
    ["an unknown field", { ...approved, more: true }],
    ["no body", null],
  ])("an approval answer naming %s is nepoznato, never a success", async (_name, body) => {
    expect(await decideMentorshipRequest(answer(200, body), { requestId: REQUEST, decision: "approve" })).toEqual(nepoznato);
  });

  it.each([
    ["the other state", approved],
    ["another request", { ...declined, requestId: OTHER }],
    ["the old answer with the decision", { decision: "decline" }],
  ])("a decline answer naming %s is nepoznato, never a success", async (_name, body) => {
    expect(await decideMentorshipRequest(answer(200, body), { requestId: REQUEST, decision: "decline" })).toEqual(nepoznato);
  });

  it.each([
    [401, { kind: "session-expired" }],
    [404, nepoznato],
    [409, { kind: "vec-odluceno" }],
    [422, { kind: "greska", code: "invalid" }],
    [400, nepoznato],
    [403, nepoznato],
    [408, nepoznato],
    [503, nepoznato],
    [201, nepoznato],
  ])("%i reads %o", async (status, expected) => {
    expect(await decideMentorshipRequest(answer(status, approved), { requestId: REQUEST, decision: "approve" })).toEqual(expected);
  });

  it("a broken connection (server off) is nepoznato: no success message", async () => {
    const off: MentorshipCall = () => Promise.reject(new TypeError("Failed to fetch"));
    expect(await decideMentorshipRequest(off, { requestId: REQUEST, decision: "approve" })).toEqual(nepoznato);
  });
});

describe("ARH-E2: the old decision route is gone from the front", () => {
  it("no hand-written source names the old teacher decision route", async () => {
    const { readFileSync, readdirSync, statSync } = await import("node:fs");
    const { join } = await import("node:path");
    const { fileURLToPath } = await import("node:url");
    const repo = fileURLToPath(new URL("../..", import.meta.url));
    const old = ["teacher", "mentorship-request-decision"].join(".");
    const hits: string[] = [];
    const walk = (dir: string): void => {
      for (const name of readdirSync(dir)) {
        if (name === "node_modules" || name === "dist" || name === ".next") continue;
        const path = join(dir, name);
        if (statSync(path).isDirectory()) walk(path);
        else if (/\.(ts|tsx)$/.test(name) && !name.includes(".generated.") && readFileSync(path, "utf8").includes(old)) hits.push(path);
      }
    };
    for (const root of ["src", "packages", "catalog", "e2e"]) walk(join(repo, root));
    expect(hits).toEqual([]);
  });
});
