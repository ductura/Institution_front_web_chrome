// The sentence next to "Započni rad" follows the server's own fields of student.work-team.get. Invented values only.
import { afterEach, describe, expect, it, vi } from "vitest";
import type { TeamRead } from "../work-team/read";
import { readSharedWork, sharedWork, TEAM_WAIT_MS, teamWorkNotStarted } from "./team-port";

const ok = (view: object) => ({ kind: "ok", view }) as TeamRead;
const notice = "shared_document_members_see_changes";

describe("sharedWork", () => {
  it.each([
    ["a member, shared document", ok({ state: "member", team: { teamId: "t", members: [] }, documentMode: "shared_document", documentNotice: notice }), "shared"],
    ["without a team yet, shared document", ok({ state: "none", formation: "student_choice", openTeams: [], documentMode: "shared_document", documentNotice: notice }), "shared"],
    ["separate parts", ok({ state: "member", team: { teamId: "t", members: [] }, documentMode: "separate_parts" }), "no"],
    ["a server without the document mode", ok({ state: "none", formation: "student_choice", openTeams: [] }), "no"],
    ["no teams", ok({ state: "disabled" }), "no"],
    ["not found", { kind: "notFound" }, "no"],
    ["signed out", { kind: "signedOut" }, "no"],
    ["unavailable", { kind: "unavailable" }, "unknown"],
  ] as const)("%s", (_name, read, said) => { expect(sharedWork(read as TeamRead)).toBe(said); });
});

describe("readSharedWork", () => {
  afterEach(() => vi.useRealTimers());

  it("a read that throws is unknown", async () => {
    expect(await readSharedWork("a", async () => { throw new Error("x"); })).toBe("unknown");
  });

  it("a read that never answers is unknown after the wait", async () => {
    vi.useFakeTimers();
    const answer = readSharedWork("a", () => new Promise(() => {}));
    await vi.advanceTimersByTimeAsync(TEAM_WAIT_MS);
    expect(await answer).toBe("unknown");
  });
});

describe("teamWorkNotStarted", () => {
  afterEach(() => vi.useRealTimers());
  const member = { ok: true, status: 200, body: { state: "member", team: { teamId: "t", members: [] }, documentMode: "shared_document", documentNotice: notice } };
  const none = { ok: true, status: 200, body: { state: "none" } };
  const failed = { ok: false, status: 503, code: "unavailable" };
  const port = (team: object, document: object) => vi.fn(async (op: string) => op === "student.work-team.get" ? team : document);
  type Call = Parameters<typeof teamWorkNotStarted>[1];

  it.each([
    ["a member whose team has no document yet", member, none, true],
    ["the team's document is open", member, { ok: true, status: 200, body: { state: "ready", documentId: "d", changes: [], notice: "not_authorship_evidence" } }, false],
    ["the document mode is off", member, { ok: true, status: 200, body: { state: "disabled" } }, false],
    ["the document read failed", member, failed, false],
    ["the team read failed", failed, none, false],
  ])("%s", async (_name, team, document, said) => {
    expect(await teamWorkNotStarted("a", port(team, document) as unknown as Call)).toBe(said);
  });

  it.each([
    ["without a team", { state: "none", formation: "student_choice", openTeams: [], documentMode: "shared_document", documentNotice: notice }],
    ["separate parts", { ...member.body, documentMode: "separate_parts" }],
    ["no teams", { state: "disabled" }],
  ])("%s: the document is not even asked for", async (_name, body) => {
    const call = port({ ok: true, status: 200, body }, none);
    expect(await teamWorkNotStarted("a", call as unknown as Call)).toBe(false);
    expect(call).toHaveBeenCalledTimes(1);
  });

  it("a read that never answers does not hold the student's work", async () => {
    vi.useFakeTimers();
    const answer = teamWorkNotStarted("a", (() => new Promise(() => {})) as unknown as Call);
    await vi.advanceTimersByTimeAsync(TEAM_WAIT_MS);
    expect(await answer).toBe(false);
  });
});
