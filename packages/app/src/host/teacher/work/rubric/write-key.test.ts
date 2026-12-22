// ARH-C1: a grade and a mark sent again after a lost answer carry the key of the first attempt, so the server writes once.
import { expect, it, vi } from "vitest";

import { createApi } from "@/client/api";

import { saveWorkGrade } from "../../../shared/work-grade/work-grade-port";
import { saveMark, type Call } from "./port";

const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
type Answer = "lost" | number;
type Body = { requestKey?: string };

/** Answers in the given order; `keys` are the keys that were sent. */
function server(success: unknown, ...answers: Answer[]) {
  const bodies: Body[] = [];
  const call = vi.fn(async (_: string, input: { body: Body }) => {
    bodies.push(input.body);
    const answer = answers.shift() ?? 200;
    if (answer === "lost") throw new TypeError("network");
    return answer === 200 ? { ok: true, status: 200, body: success } : { ok: false, status: answer, code: "x" };
  }) as unknown as Call;
  return { call, bodies, keys: () => bodies.map((b) => b.requestKey) };
}

const GRADE = { grade: "4", reason: null, publish: false, expectedSubmissionId: "s1" } as const;
const writes = [
  {
    name: "grade", success: { official: false, current: null, shown: null, history: [] },
    send: (call: Call, doc: string) => saveWorkGrade(call, doc, GRADE),
    other: (call: Call, doc: string) => saveWorkGrade(call, doc, { ...GRADE, grade: "5" }),
    moved: (call: Call, doc: string) => saveWorkGrade(call, doc, { ...GRADE, expectedSubmissionId: "s2" }),
  },
  {
    name: "mark", success: { criterionId: "k1", level: 1, note: null },
    send: (call: Call, doc: string) => saveMark(call, doc, "k1", 1, null, "s1"),
    other: (call: Call, doc: string) => saveMark(call, doc, "k1", 2, null, "s1"),
    moved: (call: Call, doc: string) => saveMark(call, doc, "k1", 1, null, "s2"),
  },
];

it.each(writes)("a $name sent again after a lost answer or a 5xx keeps its key until it is confirmed", async ({ name, success, send }) => {
  const { call, keys } = server(success, "lost", 503);
  const kinds = [];
  for (let i = 0; i < 4; i += 1) kinds.push((await send(call, `${name}-again`)).kind);
  expect(kinds).toEqual(["unconfirmed", "unconfirmed", "saved", "saved"]);
  const [first, second, third, next] = keys();
  expect(first).toMatch(UUID);
  expect([second, third]).toEqual([first, first]);
  expect(next).toMatch(UUID);
  expect(next).not.toBe(first);
});

it.each(writes)("a $name with other content, for another submission or after a 409 gets a new key", async ({ name, success, send, other, moved }) => {
  const { call, keys } = server(success, "lost", "lost", "lost", 409, 200);
  for (const press of [send, other, moved, moved, moved]) await press(call, `${name}-new`);
  const [a, b, c, refused, after] = keys();
  expect(new Set([a, b, c, after]).size).toBe(4);
  expect(refused).toBe(c);
});

it.each(writes)("a $name of one work never uses the key of another", async ({ name, success, send }) => {
  const { call, keys } = server(success, "lost", "lost", "lost", "lost");
  for (const doc of ["a", "b", "a", "b"]) await send(call, `${name}-${doc}`);
  const [a, b, again, bAgain] = keys();
  expect(a).not.toBe(b);
  expect([again, bAgain]).toEqual([a, b]);
});

it("marks of two criteria keep separate keys", async () => {
  const { call, keys } = server(null, "lost", "lost", "lost");
  for (const criterion of ["k1", "k2", "k1"]) await saveMark(call, "two-criteria", criterion, 1, null, "s1");
  const [a, b, again] = keys();
  expect(a).not.toBe(b);
  expect(again).toBe(a);
});

it("a mark on a draft carries no key: that route does not know it", async () => {
  const { call, bodies } = server({ criterionId: "k1", level: 1, note: null });
  await saveMark(call, "draft", "k1", 1, null);
  expect(bodies).toEqual([{ level: 1, note: null }]);
});

it("the shared client lets the key through on both routes", async () => {
  const sent: { path: string; body: Body }[] = [];
  const api = createApi({ baseUrl: "https://ductus.test", fetchImpl: async (url, init) => {
    sent.push({ path: new URL(String(url)).pathname, body: JSON.parse(String(init?.body)) as Body });
    return new Response(null, { status: 503 });
  } });
  const [doc, criterion, submission] = [1, 2, 3].map((n) => `00000000-0000-4000-8000-00000000000${n}`) as [string, string, string];
  expect(await saveWorkGrade(api, doc, { ...GRADE, expectedSubmissionId: submission })).toEqual({ kind: "unconfirmed" });
  expect(await saveMark(api, doc, criterion, 1, null, submission)).toEqual({ kind: "unconfirmed" });
  expect(sent).toEqual([
    { path: `/api/v1/teacher/works/${doc}/grade`, body: { ...GRADE, expectedSubmissionId: submission, requestKey: expect.stringMatching(UUID) } },
    { path: expect.stringContaining(`/teacher/works/${doc}/rubric/${criterion}`), body: { level: 1, note: null, expectedSubmissionId: submission, requestKey: expect.stringMatching(UUID) } },
  ]);
});
