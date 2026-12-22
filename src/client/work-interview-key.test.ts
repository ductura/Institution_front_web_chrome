// ARH-S9b: a student's explanation sent again after a lost answer repeats its requestKey, so it is written once.
// Invented ids and texts only.
import { expect, it } from "vitest";

import { sendInterviewExplanation } from "./work-interview";

const id = (n: number) => `00000000-0000-4000-8000-0000000000${n}`;
const TEXT = { questionId: id(71), text: "Ogledno objašnjenje." };

/** Sends once to a server that answers with `status`; gives back what went out and the outcome. */
async function sent(documentId: string, input: { questionId: string | null; text: string }, status: number) {
  const bodies: { requestKey: string }[] = [];
  const fetchImpl = (async (_: RequestInfo | URL, init?: RequestInit) => {
    bodies.push(JSON.parse(String(init?.body)) as { requestKey: string });
    const body = status === 201 ? { id: id(80), ...input, createdAt: "2026-12-22T10:00:00.000Z" } : { error: "x", code: "x" };
    return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  const outcome = await sendInterviewExplanation(documentId, input, { baseUrl: "https://app.test", fetchImpl });
  expect(bodies).toHaveLength(1);
  return { body: bodies[0]!, key: bodies[0]!.requestKey, kind: outcome.kind };
}

it("keeps the key while the outcome is unknown and takes a new one once the explanation is stored", async () => {
  const first = await sent(id(11), TEXT, 503);
  expect(first).toMatchObject({ kind: "unavailable", body: { ...TEXT, requestKey: expect.stringMatching(/^[0-9a-f-]{36}$/) as unknown } });
  expect(await sent(id(11), TEXT, 201)).toMatchObject({ kind: "ok", key: first.key });
  expect((await sent(id(11), TEXT, 503)).key).not.toBe(first.key);
});

it("another work, another question, other text and a 422 mean a new key", async () => {
  const keys = [];
  for (const [doc, input, status] of [[id(21), TEXT, 503], [id(22), TEXT, 503], [id(21), { ...TEXT, questionId: null }, 503], [id(21), { ...TEXT, text: "Drugo." }, 503], [id(21), { ...TEXT, text: "Drugo." }, 422], [id(21), { ...TEXT, text: "Drugo." }, 503]] as const) keys.push((await sent(doc, input, status)).key);
  expect(keys[4]).toBe(keys[3]);
  expect(new Set(keys).size).toBe(5);
});

it.each([403, 404, 422])("a %i after a lost answer leaves the outcome unknown", async (status) => {
  const input = { ...TEXT, text: `Objašnjenje ${status}.` };
  await sent(id(31), input, 503);
  expect((await sent(id(31), input, status)).kind).toBe("unavailable");
});
