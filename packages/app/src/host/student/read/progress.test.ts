// IDE-T8: the words of the student's own works through the real generated client, answered with the server's vectors.
import { describe, expect, it } from "vitest";

import { createApi } from "../../../../../../src/client/api.ts";
import vectors from "../../../../../../src/client/migration-contract-vectors.generated.json" with { type: "json" };
import { readWorkWords } from "./progress";

type Vector = { route: string; name: string; response: { status: number; body?: unknown } };
const answer = (name: string) => (vectors as unknown as Vector[]).find((v) => v.route === "student.assignment-progress.get" && v.name === name)!.response;
const answering = (response: { status: number; body?: unknown }) => createApi({ baseUrl: "https://app.test", fetchImpl: (async () =>
  new Response(JSON.stringify(response.body), { status: response.status, headers: { "content-type": "application/json" } })) as typeof fetch });

describe("readWorkWords", () => {
  it("gives the counted works and leaves out the one the server could not count", async () => {
    expect(await readWorkWords(answering(answer("ready")))).toEqual(new Map([["1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e01", 1240]]));
    expect(await readWorkWords(answering(answer("ready-empty")))).toEqual(new Map());
  });
  it.each(["unauthorized", "forbidden", "unavailable"])("a refused read (%s) says nothing, never zero", async (name) => {
    expect(await readWorkWords(answering(answer(name)))).toBeNull();
  });
  it("an answer outside the contract or a lost connection says nothing", async () => {
    expect(await readWorkWords(answering({ status: 200, body: { assignments: [{ assignmentId: "x" }] } }))).toBeNull();
    expect(await readWorkWords(createApi({ baseUrl: "https://app.test", fetchImpl: (async () => { throw new TypeError("offline"); }) as typeof fetch }))).toBeNull();
  });
});
