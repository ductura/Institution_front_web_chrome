// ARH-S9b: publishing an assessment again after a lost answer repeats its requestKey, so the server writes it once.
// Invented ids and texts only.
import { expect, it, vi } from "vitest";

import { createApi } from "@/client/api";

import type { Call } from "./port";
import { publishAssessment } from "./publication-port";

const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const INPUT = { rubricVersion: 1, selectedLevels: [{ criterionId: "k1", level: 2 as const }], feedback: "Ogledni tekst." };
const STORED = { id: "p1", ...INPUT, replaces: null, publishedAt: "2026-12-22T10:00:00.000Z" };
type Answer = "lost" | "unproven" | number;

/** Answers in the given order, then stores; `keys` are the keys that were sent. */
function server(...answers: Answer[]) {
  const keys: (string | undefined)[] = [];
  const call = vi.fn(async (_: string, input: { body: { requestKey?: string } }) => {
    keys.push(input.body.requestKey);
    const { requestKey: _key, ...said } = input.body;
    const answer = answers.shift() ?? 200;
    if (answer === "lost") throw new TypeError("network");
    if (answer === "unproven") return { ok: true, status: 200, body: { ...STORED, ...said, publishedAt: "x" } };
    return answer === 200 ? { ok: true, status: 200, body: { ...STORED, ...said } } : { ok: false, status: answer, code: "x" };
  }) as unknown as Call;
  return { call, keys };
}

it("keeps the key after a lost answer, a 5xx and an answer that proves nothing, until it is published", async () => {
  const { call, keys } = server("lost", 503, "unproven");
  const kinds = [];
  for (let i = 0; i < 5; i += 1) kinds.push((await publishAssessment(call, "again", INPUT, null)).kind);
  expect(kinds).toEqual(["unconfirmed", "unconfirmed", "unconfirmed", "published", "published"]);
  expect(keys[0]).toMatch(UUID);
  expect(keys.slice(1, 4)).toEqual([keys[0], keys[0], keys[0]]);
  expect(keys[4]).toMatch(UUID);
  expect(keys[4]).not.toBe(keys[0]);
});

it("other content, and the same content after a 409, go out with a new key", async () => {
  const { call, keys } = server("lost", "lost", 409);
  for (const input of [INPUT, { ...INPUT, feedback: null }, { ...INPUT, feedback: null }, { ...INPUT, feedback: null }]) await publishAssessment(call, "other", input, null);
  expect(keys[2]).toBe(keys[1]);
  expect(new Set([keys[0], keys[1], keys[3]]).size).toBe(3);
});

it("a change of only the chosen levels goes out with a new key", async () => {
  const { call, keys } = server("lost", "lost", "lost");
  const other = { ...INPUT, selectedLevels: [{ criterionId: "k1", level: 1 as const }] };
  for (const input of [INPUT, other, other]) await publishAssessment(call, "levels", input, null);
  expect(keys[1]).not.toBe(keys[0]);
  expect(keys[2]).toBe(keys[1]);
});

it("the same content for another submission goes out with a new key", async () => {
  const { call, keys } = server("lost", "lost", "lost");
  for (const submission of [null, "s1", "s1"]) await publishAssessment(call, "submission", INPUT, submission);
  expect(keys[1]).not.toBe(keys[0]);
  expect(keys[2]).toBe(keys[1]);
});

it("one work never uses the key of another", async () => {
  const { call, keys } = server("lost", "lost", "lost", "lost");
  for (const id of ["a", "b", "a", "b"]) await publishAssessment(call, id, INPUT, null);
  expect(keys[0]).not.toBe(keys[1]);
  expect(keys.slice(2)).toEqual(keys.slice(0, 2));
});

it("the shared client lets the key through", async () => {
  const bodies: unknown[] = [];
  const api = createApi({ baseUrl: "https://app.test", fetchImpl: async (_, init) => {
    bodies.push(JSON.parse(String(init?.body)));
    return new Response(null, { status: 503 });
  } });
  await publishAssessment(api, "00000000-0000-4000-8000-000000000001", INPUT, null);
  expect(bodies).toEqual([{ ...INPUT, expectedSubmissionId: null, requestKey: expect.stringMatching(UUID) as unknown }]);
});
