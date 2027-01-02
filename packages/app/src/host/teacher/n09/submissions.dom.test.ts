// @vitest-environment jsdom
// Where the submitted versions end, by the revision the history names, and how the teacher's page reads it. Synthetic numbers only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import vectors from "@/client/migration-contract-vectors.generated.json" with { type: "json" };
import type { ReplayPlayer } from "@/client/replay-record/replay-player";

import { readTeacherSubmissions, standingSubmission, submissionSteps, useWorkReading, type SubmissionEvent } from "./submissions";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
type Player = Extract<ReplayPlayer, { ok: true }>;
let root: Root | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; vi.unstubAllGlobals(); });

const id = (n: number) => `00000000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`;
const submission = (attempt: number, revision: number): SubmissionEvent => ({ kind: "submission", attempt, submissionId: id(attempt), revision });
const withdrawal = (attempt: number, revision: number): SubmissionEvent => ({ kind: "withdrawal", attempt, submissionId: id(attempt), revision });

/** A record by the segment of each change; what the marks are placed by, nothing else. */
const record = (segments: readonly number[], gap?: "starts_later" | "resumed") => ({
  total: segments.length,
  entries: [...(gap === undefined ? [] : [{ entry: "gap", gap, beforeIndex: 1 }]), ...segments.map((segment, i) => ({ entry: "change", change: { index: i + 1, segment, blockIds: [] } }))],
}) as unknown as Pick<Player, "entries" | "total">;
const placed = (events: readonly SubmissionEvent[], of: ReturnType<typeof record>, pinned: number | null = null) => [...submissionSteps(events, of, pinned)];

describe("where a submitted version ends", () => {
  // Revisions 1 to 4; the third segment has no change of its own.
  const four = record([0, 0, 1, 3, 3, 3]);

  it("is the last change of the segment its revision names, for every version", () => {
    expect(placed([submission(1, 1), submission(2, 2), submission(3, 4)], four)).toEqual([[2, 1], [3, 2], [6, 3]]);
  });

  it("stands until withdrawn, and again once submitted again", () => {
    const sent = { kind: "submission", attempt: 1, submissionId: "a", revision: 1, at: "2026-03-01T10:00:00Z" } as const;
    const taken = { ...sent, kind: "withdrawal" } as const;
    const cases = [[], [sent], [sent, taken], [sent, taken, { ...sent, attempt: 2, submissionId: "b" }]];
    expect(cases.map((events) => standingSubmission(events, null))).toEqual([false, true, false, true]);
  });

  it("does not stand once sent back for rework, and stands again when submitted after the return", () => {
    const sent = { kind: "submission", attempt: 1, submissionId: "a", revision: 1, at: "2026-03-01T10:00:00Z" } as const;
    const again = { ...sent, attempt: 2, submissionId: "b", at: "2026-03-05T10:00:00Z" } as const;
    expect(standingSubmission([sent], "2026-03-02T10:00:00Z")).toBe(false);
    expect(standingSubmission([sent, again], "2026-03-02T10:00:00Z")).toBe(true);
  });

  it("is nowhere for a work that was never submitted, nor without a history", () => {
    expect(placed([], four)).toEqual([]);
  });

  it("is never rounded to a neighbour: a revision without a change, past the record or before it is not drawn", () => {
    expect(placed([submission(1, 3), submission(2, 5), submission(3, 0)], four)).toEqual([]);
    expect(placed([submission(1, 1)], record([]), 1)).toEqual([]);
  });

  it("is not guessed in a record that begins after the work did; a later gap changes nothing", () => {
    expect(placed([submission(1, 1), submission(2, 2)], record([0, 1], "starts_later"))).toEqual([]);
    expect(placed([submission(1, 1), submission(2, 2)], record([0, 1], "resumed"))).toEqual([[1, 1], [2, 2]]);
  });

  it("leaves a withdrawn version out and keeps the one submitted again, also over the same revision", () => {
    expect(placed([submission(1, 2), withdrawal(1, 2), submission(2, 4)], four)).toEqual([[6, 2]]);
    expect(placed([submission(1, 2), withdrawal(1, 2), submission(2, 2)], four)).toEqual([[3, 2]]);
    expect(placed([submission(1, 4), withdrawal(1, 4)], four, 4)).toEqual([]);
  });

  it("is the end of a record pinned to it, by the version's own number, or by the revision when there is no history", () => {
    expect(placed([submission(1, 1), submission(2, 4)], four, 4)).toEqual([[2, 1], [6, 2]]);
    // The last segment took no change: the pinned record still ends with that version.
    expect(placed([submission(1, 3)], record([0, 1]), 3)).toEqual([[2, 1]]);
    expect(placed([], four, 4)).toEqual([[6, 4]]);
  });
});

describe("the teacher's reading of the history", () => {
  const ASSIGNMENT = id(11), STUDENT = id(12), DOC = id(13);
  const middle = (vectors as unknown as { route: string; name: string; response: { body: Record<string, unknown> } }[]).find((v) => v.route === "teacher.work.get" && v.name === "middle-work")!.response.body;
  const answers = (work: number, history: number) => {
    const asked: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      asked.push(url.replace(/^.*\/api\/v1\//, ""));
      const own = url.endsWith(`/teacher/works/${DOC}`);
      const status = own ? work : url.includes("history") ? history : 404;
      const body = own && status === 200 ? { ...middle, documentId: DOC, assignmentId: ASSIGNMENT, studentId: STUDENT } : { error: "not_found" };
      return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
    }));
    return asked;
  };
  async function reading() {
    let held!: ReturnType<typeof useWorkReading>;
    function Reader() { held = useWorkReading(); return null; }
    root = createRoot(document.body.appendChild(document.createElement("div")));
    await act(async () => { root!.render(h(Reader)); });
    return held;
  }

  it("names the assignment and the student of the work the page read, and asks for the work once", async () => {
    const asked = answers(200, 403);
    const { readCrumb, readHistory } = await reading();
    await readCrumb(DOC);
    // Refused: no version, and no error for the page.
    expect(await readHistory()).toEqual([]);
    expect(asked.filter((url) => url === `teacher/works/${DOC}`)).toHaveLength(1);
    const history = asked.filter((url) => url.includes("history"));
    expect(history).toHaveLength(1);
    expect(history[0]).toContain(ASSIGNMENT);
    expect(history[0]).toContain(STUDENT);
  });

  it("asks for no history of a work the teacher may not read", async () => {
    const asked = answers(404, 200);
    const { readCrumb, readHistory } = await reading();
    expect(await readCrumb(DOC)).toBeNull();
    expect(await readHistory()).toEqual([]);
    expect(asked.some((url) => url.includes("history"))).toBe(false);
  });

  it("asks for nothing when an id is not one the contract knows", async () => {
    const asked = answers(200, 200);
    expect(await readTeacherSubmissions("invented-assignment", STUDENT)).toEqual([]);
    expect(asked).toEqual([]);
  });
});
