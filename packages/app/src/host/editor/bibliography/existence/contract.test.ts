import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { readExistence, type ExistenceCall } from "./contract";

type Answer = { ok: boolean; status: number; body?: unknown };
const fake = (answer: Answer | Error, seen: unknown[] = []) => (async (id: string, input: unknown) => {
  seen.push([id, input]);
  if (answer instanceof Error) throw answer;
  return answer;
}) as unknown as ExistenceCall;

const QUERY = { title: "Ogledni naslov", authors: "Horvat, Ana", year: "2021" };

describe("readExistence", () => {
  it("sends only the query and carries the answer over", async () => {
    const seen: unknown[] = [];
    const retraction = { kind: "retracted", source: "Crossref", noticeDoi: "10.5555/obavijest.1", date: "2024-02-01" };
    const read = await readExistence(fake({ ok: true, status: 200, body: { verdict: "found", score: 0.93, matchedTitle: "Ogledni naslov", doiResolved: true, retraction } }, seen), QUERY);
    expect(seen).toEqual([["citations.verify-existence.get", { params: undefined, query: QUERY, body: undefined }]]);
    expect(read).toEqual({ kind: "answer", verdict: "found", matchedTitle: "Ogledni naslov", retraction });
  });

  it("reads a session that ended as signedOut", async () => {
    expect(await readExistence(fake({ ok: false, status: 401 }), QUERY)).toEqual({ kind: "signedOut" });
  });

  it("reads every other failure as unavailable, never as not found", async () => {
    for (const answer of [
      { ok: false, status: 503 }, { ok: false, status: 422 }, { ok: false, status: 403 }, { ok: false, status: 0 },
      { ok: true, status: 200, body: { verdict: "unchecked" } },
      { ok: true, status: 200, body: { verdict: "found", extra: 1 } },
      { ok: true, status: 204, body: { verdict: "found" } },
    ]) expect(await readExistence(fake(answer), QUERY)).toEqual({ kind: "unavailable" });
    expect(await readExistence(fake(new Error("mreža")), QUERY)).toEqual({ kind: "unavailable" });
  });
});

it("reaches the server only through the generated client, and only the one operation", () => {
  const dir = import.meta.dirname;
  for (const file of ["query.ts", "model.ts", "messages.hr.ts", "lekta-existence.mjs"]) {
    expect(readFileSync(`${dir}/${file}`, "utf8"), file).not.toMatch(/\b(?:fetch|createApi|XMLHttpRequest|sendBeacon)\b|\/api\/v\d/);
  }
  const code = readFileSync(`${dir}/contract.ts`, "utf8");
  expect(code).not.toMatch(/\bfetch\b|\/api\/v\d/);
  expect([...code.matchAll(/call\("([^"]+)"/g)].map((m) => m[1])).toEqual(["citations.verify-existence.get"]);
});
