import { expect, it } from "vitest";

import { createApi } from "./api";
import { createEventExplanations } from "./event-explanations";
import vectors from "./migration-contract-vectors.generated.json";

type Vector = { route: string; name: string; response: { status: number; body: unknown } };
const answer = (route: string, name: string) => {
  const { status, body } = (vectors as unknown as Vector[]).find((v) => v.route === route && v.name === name)!.response;
  return async () => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
};
const port = (fetcher: () => Promise<Response>) => createEventExplanations(createApi({ baseUrl: "https://ductura.example.invalid", fetchImpl: fetcher }));
const INPUT = { eventId: "pastes/0", context: "dictated", text: "Ogledni tekst.", supersedes: null } as const;

it("reads the trail as the server's own examples give it", async () => {
  const list = await port(answer("work.event-explanations.get", "listed")).list("rad");
  expect(list.kind === "ok" && list.rows[0]).toEqual({ id: "6a5b4c3d-2e1f-4a0b-9c8d-7e6f5a4b3c41", eventId: "pastes/0", context: "own_notes", text: null, supersedes: null, createdAt: "2026-12-09T09:15:00.123Z" });
  for (const [name, kind] of [["unauthorized", "signedOut"], ["not-found", "unavailable"], ["unavailable", "unavailable"]] as const) {
    expect(await port(answer("work.event-explanations.get", name)).list("rad")).toEqual({ kind });
  }
});

it("tells a refusal, a newer explanation and an unknown outcome apart", async () => {
  expect(await port(answer("work.event-explanations.post", "created")).send("rad", INPUT)).toMatchObject({ kind: "ok", row: INPUT });
  for (const [name, kind] of [["unauthorized", "signedOut"], ["reader-not-owner", "forbidden"], ["not-found", "forbidden"], ["invalid-input", "invalid"], ["conflict", "moved"], ["unavailable", "unknown"]] as const) {
    expect(await port(answer("work.event-explanations.post", name)).send("rad", INPUT)).toEqual({ kind });
  }
  expect(await port(async () => { throw new TypeError("network"); }).send("rad", INPUT)).toEqual({ kind: "unknown" });
});
