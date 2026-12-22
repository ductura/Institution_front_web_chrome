// The sentence next to "Započni rad" follows the server's own fields of student.work-team.get. Invented values only.
import { afterEach, describe, expect, it, vi } from "vitest";
import type { TeamRead } from "../work-team/read";
import { DOCUMENT_WAIT_MS, readSharedWork, readTeamStart, sharedWork, TEAM_WAIT_MS } from "./team-port";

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

describe("readTeamStart", () => {
  afterEach(() => vi.useRealTimers());
  const member = { ok: true, status: 200, body: { state: "member", team: { teamId: "t", members: [] }, documentMode: "shared_document", documentNotice: notice } };
  const none = { ok: true, status: 200, body: { state: "none" } };
  const failed = { ok: false, status: 503, code: "unavailable" };
  const port = (team: object, document: object) => vi.fn(async (op: string) => op === "student.work-team.get" ? team : document);
  const settled = () => new Promise((resolve) => setTimeout(resolve, 0));
  type Call = Parameters<typeof readTeamStart>[1];

  it.each([
    ["a member whose team has no document yet", member, none, "notStarted"],
    ["the team's document is open", member, { ok: true, status: 200, body: { state: "ready", documentId: "d", changes: [], notice: "not_authorship_evidence" } }, "no"],
    ["the document mode is off", member, { ok: true, status: 200, body: { state: "disabled" } }, "no"],
    ["the document read failed", member, failed, "unknown"],
    ["the team read failed", failed, none, "unknown"],
  ])("%s", async (_name, team, document, said) => {
    const ask = readTeamStart("a", port(team, document) as unknown as Call);
    await settled();
    expect(await ask()).toBe(said);
  });

  it.each([
    ["without a team", { state: "none", formation: "student_choice", openTeams: [], documentMode: "shared_document", documentNotice: notice }],
    ["separate parts", { ...member.body, documentMode: "separate_parts" }],
    ["no teams", { state: "disabled" }],
  ])("%s: the document is not even asked for", async (_name, body) => {
    const call = port({ ok: true, status: 200, body }, none);
    const ask = readTeamStart("a", call as unknown as Call);
    await settled();
    expect(await ask()).toBe("no");
    expect(call).toHaveBeenCalledTimes(1);
  });

  it("a work not known to be the team's is never held, also while the team's answer has not come", async () => {
    vi.useFakeTimers();
    const ask = readTeamStart("a", (() => new Promise(() => {})) as unknown as Call);
    // No timer is advanced: the answer is there at once.
    expect(await ask()).toBe("unknown");
    expect(vi.getTimerCount()).toBe(0);
  });

  it("a known team waits for its document at most a second", async () => {
    vi.useFakeTimers();
    const ask = readTeamStart("a", ((op: string) => op === "student.work-team.get" ? Promise.resolve(member) : new Promise(() => {})) as unknown as Call);
    await vi.advanceTimersByTimeAsync(0);
    let said: string | null = null;
    void ask().then((value) => { said = value; });
    await vi.advanceTimersByTimeAsync(DOCUMENT_WAIT_MS - 1);
    expect(said).toBeNull();
    await vi.advanceTimersByTimeAsync(1);
    expect(said).toBe("unknown");
    expect(DOCUMENT_WAIT_MS).toBeLessThanOrEqual(1_000);
  });

  it("after the server's refusal the team's late answer is waited for, at most a second", async () => {
    vi.useFakeTimers();
    const ask = readTeamStart("a", (async (op: string) => {
      await new Promise((resolve) => setTimeout(resolve, 200));
      return op === "student.work-team.get" ? member : none;
    }) as unknown as Call);
    const answer = ask(true);
    await vi.advanceTimersByTimeAsync(400);
    expect(await answer).toBe("notStarted");
  });
});
