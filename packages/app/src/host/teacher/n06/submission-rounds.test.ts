import { describe, expect, it } from "vitest";
import { ASSIGNMENT, STUDENT, FAKE_EVENTS } from "../submissions/history/fake-port";
import vectors from "@/client/migration-contract-vectors.generated.json" with { type: "json" };
import { readRound, readRounds } from "./submission-rounds";

const documentId = "izmisljeni-rad-predaje-0001";
const work = { documentId, assignmentId: ASSIGNMENT, studentId: STUDENT, studentName: null,
  state: "predano", prevDocumentId: null, nextDocumentId: null };
const third = { ...FAKE_EVENTS[2]!, attempt: 3, revision: 12, submissionId: STUDENT, id: STUDENT };
const version = { revision: 8, round: 2, current: false, document: '{"schemaVersion":1,"nodes":[]}' };
const base = "/api/v1/teacher";
function server(events: unknown[], stored = version, metadata = work) {
  const paths: string[] = [];
  const fetchImpl: typeof fetch = async input => {
    const path = new URL(String(input)).pathname;
    paths.push(path);
    const data = path === base + "/works/" + documentId ? metadata
      : path === base + "/assignments/" + ASSIGNMENT + "/students/" + STUDENT + "/submission-history" ? { events }
      : path === base + "/works/" + documentId + "/submission-versions/8" ? stored : null;
    return new Response(JSON.stringify(data), { status: data ? 200 : 404, headers: { "content-type": "application/json" } });
  };
  return { paths, baseUrl: "https://primjer.invalid", fetchImpl };
}

describe("teacher submission rounds", () => {
  it("uses the student history, excludes withdrawals even when unordered, and reads only the selected round", async () => {
    const options = server([third, ...FAKE_EVENTS].reverse());
    const list = await readRounds(documentId, ASSIGNMENT, options);
    expect(list.kind).toBe("ready");
    if (list.kind !== "ready") return;
    expect(list.data.map(e => e.attempt)).toEqual([3, 2]);
    expect(options.paths).toHaveLength(2);
    expect(await readRound(documentId, list.data[1]!, options)).toEqual({ kind: "ready", data: version.document });
    expect(options.paths).toHaveLength(3);
  });
  it("preserves the two attempts but only opens the latest for an identical revision", async () => {
    const options = server([...FAKE_EVENTS, { ...third, revision: 8 }]);
    const list = await readRounds(documentId, ASSIGNMENT, options);
    if (list.kind !== "ready") throw new Error(list.kind);
    expect(list.data.map(e => e.readable)).toEqual([true, false]);
    expect((await readRound(documentId, list.data[1]!, options)).kind).toBe("unavailable");
    expect(options.paths).toHaveLength(2);
    expect((await readRound(documentId, list.data[0]!, options)).kind).toBe("unavailable");
  });
  it("rejects a changed round or revision and never falls back to live text", async () => {
    for (const change of [{ revision: 10 }, { round: 3 }]) {
      const options = server([...FAKE_EVENTS], { ...version, ...change });
      const list = await readRounds(documentId, ASSIGNMENT, options);
      if (list.kind !== "ready") throw new Error(list.kind);
      expect(await readRound(documentId, list.data[0]!, options)).toEqual({ kind: "unavailable" });
      expect(options.paths).toHaveLength(3);
    }
  });
  it("distinguishes an empty history from a duplicated event or unavailable service", async () => {
    expect(await readRounds(documentId, ASSIGNMENT, server([]))).toEqual({ kind: "ready", data: [] });
    expect((await readRounds(documentId, ASSIGNMENT, server([...FAKE_EVENTS, FAKE_EVENTS[1]]))).kind).toBe("unavailable");
    const options = { ...server([]), fetchImpl: async () => { throw new Error("offline"); } };
    expect((await readRounds(documentId, ASSIGNMENT, options)).kind).toBe("unavailable");
  });
  it("stops before reading another assignment or work", async () => {
    for (const change of [{ documentId: "drugi" }, { assignmentId: STUDENT }]) {
      const options = server([], version, { ...work, ...change });
      expect((await readRounds(documentId, ASSIGNMENT, options)).kind).toBe("unavailable");
      expect(options.paths).toHaveLength(1);
    }
  });
  it("checks a receipt against the student, assignment, work and attempt identifiers", async () => {
    const fixture = (vectors as unknown as { route: string; name: string; response: { body: { events: {receipt: {payload: object}}[] } } }[])
      .find(v => v.route === "teacher.submission-history.get" && v.name === "history")!.response.body.events[0]!;
    for (const patch of [{}, {principalId: ASSIGNMENT}, {assignmentId: STUDENT}, {documentId: "drugi"}, {submissionId: STUDENT}, {revision: 9}]) {
      const receipt = { ...fixture.receipt, payload: { ...fixture.receipt.payload, principalId: STUDENT, ...patch } };
      const list = await readRounds(documentId, ASSIGNMENT, server([{ ...fixture, receipt }]));
      expect(list.kind).toBe(Object.keys(patch).length ? "unavailable" : "ready");
    }
  });
});

describe("rounds while names are hidden", () => {
  const history = base + "/assignments/" + ASSIGNMENT + "/students/" + STUDENT + "/submission-history";
  const label = (n: number) => `00000000-0000-4000-8000-0000000000f${n}`;
  const event = (kind: "submission" | "withdrawal", attempt: number, revision: number, submissionId = label(attempt)) => ({ kind, attempt, revision, submissionId, receipt: null });
  function hidden(third: unknown, status = 200) {
    const paths: string[] = [];
    const fetchImpl: typeof fetch = async input => {
      const path = new URL(String(input)).pathname;
      paths.push(path);
      const [code, data] = path === history ? [503, { error: "unavailable" }] : path === history + "-v3" ? [status, third]
        : path === base + "/works/" + documentId + "/submission-versions/8" ? [200, version] : [200, work];
      return Response.json(data, { status: code as number });
    };
    return { paths, baseUrl: "https://primjer.invalid", fetchImpl };
  }
  it("lists the rounds of the third route without times, without the withdrawn one, and opens a round", async () => {
    const options = hidden({ withheld: true, events: [event("submission", 1, 7), event("withdrawal", 1, 7), event("submission", 2, 8), event("submission", 3, 9)] });
    const list = await readRounds(documentId, ASSIGNMENT, options);
    if (list.kind !== "ready") throw new Error(list.kind);
    expect(list.data.map(r => [r.attempt, r.revision, r.at, r.afterDeadline, r.readable])).toEqual([[3, 9, null, null, true], [2, 8, null, null, true]]);
    // The label is the one the other routes give for the same submission while names are hidden.
    expect(list.data.map(r => r.submissionId)).toEqual([label(3), label(2)]);
    expect(options.paths.slice(1)).toEqual([history, history + "-v3"]);
    expect(await readRound(documentId, list.data[1]!, options)).toEqual({ kind: "ready", data: version.document });
  });
  it("reads the full third answer exactly as the first one", async () => {
    const list = await readRounds(documentId, ASSIGNMENT, hidden({ withheld: false, events: FAKE_EVENTS }));
    expect(list).toEqual(await readRounds(documentId, ASSIGNMENT, server([...FAKE_EVENTS])));
  });
  it("does not guess when one attempt is listed twice, or when the third route is refused", async () => {
    const twice = hidden({ withheld: true, events: [event("submission", 1, 7), event("submission", 1, 8)] });
    expect((await readRounds(documentId, ASSIGNMENT, twice)).kind).toBe("unavailable");
    const oneLabel = hidden({ withheld: true, events: [event("submission", 1, 7), event("submission", 2, 8, label(1))] });
    expect((await readRounds(documentId, ASSIGNMENT, oneLabel)).kind).toBe("unavailable");
    expect((await readRounds(documentId, ASSIGNMENT, hidden({ error: "unavailable" }, 503))).kind).toBe("unavailable");
    expect((await readRounds(documentId, ASSIGNMENT, hidden({ error: "unauthenticated" }, 401))).kind).toBe("signedOut");
  });
});
