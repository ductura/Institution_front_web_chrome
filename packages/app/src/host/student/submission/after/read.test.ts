// The three states of the submitted work, read over HTTP answers from the contract excerpt, and the border that
// keeps the teacher's private records out of the student's browser.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { assert, describe, expect, it } from "vitest";
import vectors from "../../../../../../../src/client/migration-contract-vectors.generated.json" with { type: "json" };
import { readAfterSubmission, standingOf } from "./read";

type Body = Record<string, unknown>;
const bodyOf = (route: string, name: string) =>
  structuredClone(vectors.find((v) => v.route === route && v.name === name)!.response.body) as Body;

const history = bodyOf("student.submission-history.get", "history") as { events: { kind: string; at: string; receipt: { payload: { assignmentId: string } } }[] };
const only = { ...history, events: history.events.filter((e) => e.kind === "submission").slice(0, 1) };
const { at, receipt } = only.events[0]!;
const assignmentId = receipt.payload.assignmentId;
const later = new Date(Date.parse(at) + 86_400_000).toISOString();
const earlier = new Date(Date.parse(at) - 86_400_000).toISOString();
const returned = (returnedAt: string) => ({ returned: { round: 1, revisionDueAt: null, returnedAt } });

/** Answers by the end of the path; a missing one is 404, a number is that status. */
function server(answers: Record<string, Body | number>) {
  const paths: string[] = [];
  const all: Record<string, Body | number> = {
    history: only, "revision-due": { returned: null }, "revision-plans": { plans: [] }, list: { comments: [] }, ...answers,
  };
  const fetchImpl: typeof fetch = async (input) => {
    const path = new URL(String(input)).pathname;
    paths.push(path);
    const answer = Object.entries(all).find(([end]) => path.endsWith("/" + end))?.[1] ?? 404;
    return typeof answer === "number"
      ? Response.json({ error: "x", code: answer === 404 ? "not_found" : answer === 401 ? "unauthorized" : "unavailable", messageKey: "errors.x", status: answer, requestId: "00000000-0000-4000-8000-000000000001" }, { status: answer })
      : Response.json(answer);
  };
  return { paths, options: { fetchImpl, baseUrl: "https://ductura.example.invalid" } };
}
async function read(answers: Record<string, Body | number> = {}) {
  const { options, paths } = server(answers);
  const result = await readAfterSubmission(assignmentId, options);
  return { result, paths };
}
async function work(answers: Record<string, Body | number> = {}) {
  const { result } = await read(answers);
  assert(result.kind === "ready");
  return result.work;
}

const GRADE = "grade", SAID = "assessment-publication";
describe("what the teacher published on a submitted work", () => {
  const graded = (publishedAt: string) => { const body = bodyOf("student.work-grade.get", "corrected-with-points") as { grade: object }; return { ...body, grade: { ...body.grade, publishedAt } }; };
  const explained = (publishedAt: string) => { const body = bodyOf("student.assessment-publication.get", "published") as { publication: object }; return { publication: { ...body.publication, publishedAt } }; };
  const none = bodyOf("student.work-grade.get", "not-published");

  it("carries the grade with its points, before the explanation", async () => {
    const { published, unread } = await work({ [GRADE]: graded(later), [SAID]: explained(later) });
    expect(published).toMatchObject({ kind: "grade", publishedAt: later });
    expect(published!.grade).toMatch(/5.*17[.,]5.*20/);
    expect(unread).toEqual([]);
  });
  it("carries the explanation alone while the server answers without a grade", async () => {
    expect((await work({ [GRADE]: none, [SAID]: explained(later) })).published).toEqual({ kind: "explanation", publishedAt: later, grade: null });
    expect((await work({ [GRADE]: none, [SAID]: bodyOf("student.assessment-publication.get", "not-published") })).published).toBeNull();
  });
  it("leaves out what was published on an earlier submission", async () => {
    expect((await work({ [GRADE]: graded(earlier), [SAID]: explained(earlier) })).published).toBeNull();
  });
  it("names a failed read, and an ended session, instead of saying there is no grade", async () => {
    expect(await work({ [GRADE]: 503 })).toMatchObject({ published: null, unread: ["published"] });
    expect(await work({ [GRADE]: none, [SAID]: 503 })).toMatchObject({ published: null, unread: ["published"] });
    expect((await read({ [GRADE]: 401 })).result.kind).toBe("signedOut");
  });
});

describe("the state of a submitted work", () => {
  it("waits while nothing is published and nothing was sent back", async () => {
    expect(await work()).toMatchObject({ standing: "waiting", conclusion: null, due: null, tasks: [], unread: [] });
  });
  it("shows the published conclusion", async () => {
    const letter = { text: "Osvrt.", publishedAt: later };
    expect(await work({ conclusion: letter })).toMatchObject({ standing: "concluded", conclusion: letter });
  });
  it("puts the rework before the conclusion", async () => {
    expect(await work({ conclusion: { text: "Osvrt.", publishedAt: later }, "revision-due": returned(later) }))
      .toMatchObject({ standing: "rework", conclusion: null, due: { round: 1 } });
  });
  it("leaves out a conclusion and a return of an earlier round", () => {
    expect(standingOf(at, { round: 1, revisionDueAt: null, returnedAt: earlier }, { text: "Osvrt.", publishedAt: earlier })).toBe("waiting");
  });
  it("does not guess the state when a deciding read failed", async () => {
    expect(await work({ "revision-due": 503 })).toMatchObject({ standing: null, unread: ["due"] });
    expect(await work({ conclusion: 503 })).toMatchObject({ standing: null, unread: ["conclusion"] });
    expect(await work({ conclusion: 503, "revision-due": returned(later) })).toMatchObject({ standing: "rework", unread: ["conclusion"] });
  });
  it("names unread comments and an unread plan instead of an empty list", async () => {
    expect(await work({ list: 503, "revision-plans": 503, "revision-due": returned(later) }))
      .toMatchObject({ standing: "rework", tasks: [], unread: ["comments", "plan"] });
  });
  it("lists what is left of the plan of this submission", async () => {
    // The contract gives plan times to the whole minute.
    const minute = later.slice(0, 16) + ":00.000Z";
    const uuid = (n: number) => `00000000-0000-4000-8000-0000000000c${n}`;
    const item = (position: number, text: string, state?: string) => ({
      id: uuid(position), position, text, nodeId: null,
      steps: state ? [{ seq: 1, kind: state === "returned" ? "decision" : "response", state, text: null, createdAt: minute }] : [],
    });
    const { submitted } = await work();
    const plan = (revision: number, items: Body[]) => ({ id: uuid(0), revision, createdAt: minute, items });
    const answers = (plans: Body[]) => work({ "revision-due": returned(later), "revision-plans": { plans } });
    const items = [item(1, "Bez odgovora"), item(2, "Izmijenjeno", "revised"), item(3, "Vraćeno", "returned"), item(4, "Prihvaćeno", "accepted")];
    const shown = await answers([plan(submitted.revision, items)]);
    expect(shown.unread).toEqual([]);
    expect(shown.tasks.map((t) => t.text)).toEqual(["Bez odgovora", "Vraćeno"]);
    // A plan of another submission is not this round's.
    expect((await answers([plan(submitted.revision + 1, items)])).tasks).toEqual([]);
  });
  it("has nothing to show without a submission, and asks to sign in again", async () => {
    expect((await read({ history: { ...only, events: [] } })).result).toEqual({ kind: "none" });
    expect((await read({ history: 401 })).result).toEqual({ kind: "signedOut" });
    expect((await read({ conclusion: 401 })).result).toEqual({ kind: "signedOut" });
    expect((await read({ history: 503 })).result).toEqual({ kind: "unavailable" });
  });
  it("does not show an older submission in place of the last one without a receipt", async () => {
    const id = "00000000-0000-4000-8000-0000000000b2";
    const last = { ...only.events[0]!, id, submissionId: id, attempt: 2, at: later, receipt: null };
    expect((await read({ history: { ...only, events: [...only.events, last] } })).result).toEqual({ kind: "unconfirmed" });
  });
  it("opens from the signed receipt when the history does not list it, or cannot be read", async () => {
    const { submitted } = await work();
    const receipt = { ...submitted, submissionId: "00000000-0000-4000-8000-0000000000b3", revision: submitted.revision + 1, at: later };
    const open = async (answers: Record<string, Body | number>) => (await readAfterSubmission(assignmentId, server(answers).options, receipt));
    expect(await open({ history: { ...only, events: [] } })).toMatchObject({ kind: "ready", work: { submitted: receipt, versions: [receipt], unread: [] } });
    expect(await open({})).toMatchObject({ kind: "ready", work: { submitted: receipt, versions: [submitted, receipt] } });
    expect(await open({ history: 503 })).toMatchObject({ kind: "ready", work: { submitted: receipt, versions: [receipt], unread: ["history"] } });
  });
  it("lists a submission once when both the receipt and the history name it", async () => {
    const { submitted } = await work();
    expect(await readAfterSubmission(assignmentId, server({}).options, submitted)).toMatchObject({ kind: "ready", work: { versions: [submitted] } });
  });
  it("shows nothing of a withdrawn submission", async () => {
    expect((await read({ history: { ...history, events: history.events.slice(0, 2) } })).result).toEqual({ kind: "none" });
  });
});

describe("the teacher's private records stay with the teacher", () => {
  it("refuses a conclusion that carries anything but the text and the time", async () => {
    const leaked = { text: "Osvrt.", publishedAt: later, draft: "TAJNO nacrt", notes: ["TAJNO bilješka"], readingProgress: "TAJNO 3 od 7" };
    const { result, paths } = await read({ conclusion: leaked });
    expect(JSON.stringify(result)).not.toContain("TAJNO");
    assert(result.kind === "ready");
    expect(result.work).toMatchObject({ standing: null, conclusion: null, unread: ["conclusion"] });
    expect(paths.filter((p) => /teacher|private|draft|progress/.test(p))).toEqual([]);
  });
  it("the contract answers the student with the text and the time alone", () => {
    expect(Object.keys(bodyOf("student.work-conclusion.get", "published")).sort()).toEqual(["publishedAt", "text"]);
  });
  it("names no teacher route in this folder", () => {
    expect(readFileSync(join(import.meta.dirname, "read.ts"), "utf8")).not.toMatch(/["'`]teacher\./);
  });
});
