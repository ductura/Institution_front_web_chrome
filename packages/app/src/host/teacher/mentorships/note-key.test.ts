// ARH-S9b: a mentor's note sent again after a lost answer repeats its requestKey, so it is written once.
// Invented ids and texts only.
import { expect, it } from "vitest";

import { createApi } from "@/client/api";

import { addNote } from "./notes-port";

const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/** The shared client over a server that answers in the given order, then stores. */
function server(...answers: ("lost" | "unreadable" | number)[]) {
  const bodies: { body: string; requestKey: string }[] = [];
  const api = createApi({ baseUrl: "https://app.test", fetchImpl: async (_, init) => {
    const sent = JSON.parse(String(init?.body)) as { body: string; requestKey: string };
    bodies.push(sent);
    const answer = answers.shift() ?? 201;
    if (answer === "lost") throw new TypeError("network");
    if (answer === "unreadable") return json(201, { id: 1 });
    return answer === 201 ? json(201, { id: id(9), body: sent.body, createdAt: "2026-12-22T10:00:00.000Z" }) : json(answer, { error: "x", code: "x" });
  } });
  return { api, bodies, keys: () => bodies.map((b) => b.requestKey) };
}

it("keeps the key after a lost answer, a 5xx and an unreadable answer, until the note is saved", async () => {
  const { api, bodies, keys } = server("lost", 503, "unreadable");
  const outcomes = [];
  for (let i = 0; i < 5; i += 1) outcomes.push((await addNote(api, id(1), "Ogledna bilješka.")).outcome);
  expect(outcomes).toEqual(["unknown", "unknown", "unknown", "saved", "saved"]);
  expect(bodies[0]).toEqual({ body: "Ogledna bilješka.", requestKey: expect.stringMatching(UUID) as unknown });
  const [first, second, third, saved, next] = keys();
  expect([second, third, saved]).toEqual([first, first, first]);
  expect(next).not.toBe(first);
});

it("other text, another mentorship and the same text after a 422 go out with a new key", async () => {
  const { api, keys } = server("lost", "lost", "lost", 422);
  await addNote(api, id(2), "Prva.");
  await addNote(api, id(3), "Prva.");
  await addNote(api, id(2), "Druga.");
  await addNote(api, id(2), "Druga.");
  await addNote(api, id(2), "Druga.");
  const [first, other, changed, refused, after] = keys();
  expect(refused).toBe(changed);
  expect(new Set([first, other, changed, after]).size).toBe(4);
});

it.each([403, 404, 422])("a %i after a lost answer does not claim that the note was not saved", async (status) => {
  const { api } = server("lost", status);
  await addNote(api, id(4), `Bilješka ${status}.`);
  expect((await addNote(api, id(4), `Bilješka ${status}.`)).outcome).toBe("unknown");
});
