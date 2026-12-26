// @vitest-environment jsdom
// The list read through the real client (createApi, contract check included), not a double: the answer SRV sends for
// student.questionnaires.get (server/contracts/vectors/student.questionnaires.get.json, vector "open") is read as a list,
// and an answer outside the contract is never taken for an empty list.
import { describe, expect, it } from "vitest";

import { createApi } from "@/client/api";
import { readList, readPublished, readResults } from "./read";

const OPEN = {
  questionnaires: [
    {
      id: "00000000-0000-4000-8000-0000000000b1",
      courseId: "00000000-0000-4000-8000-0000000000c1",
      title: "Ogledno istraživanje: navike kompostiranja",
      participated: false,
    },
  ],
};
const answer = (body: unknown, status = 200, type = "application/json") =>
  createApi({
    baseUrl: "https://app.test",
    fetchImpl: (async () => new Response(JSON.stringify(body), { status, headers: { "content-type": type } })) as typeof fetch,
  });

describe("readList through the real client", () => {
  it("reads the answer exactly as SRV sends it", async () => {
    expect(await readList(answer(OPEN))).toEqual({ kind: "ok", questionnaires: OPEN.questionnaires });
  });
  it("reads it with a charset on the content type too", async () => {
    expect(await readList(answer(OPEN, 200, "application/json; charset=utf-8"))).toEqual({ kind: "ok", questionnaires: OPEN.questionnaires });
  });
  it("an answer outside the contract is unavailable, not an empty list", async () => {
    expect(await readList(answer({ questionnaires: [{ ...OPEN.questionnaires[0], extra: 1 }] }))).toEqual({ kind: "unavailable" });
    expect(await readList(answer({ items: [] }))).toEqual({ kind: "unavailable" });
  });
});

describe("published results through the real client", () => {
  const HEAD = { id: "00000000-0000-4000-8000-0000000000b1", courseId: "00000000-0000-4000-8000-0000000000c1", title: "Ogledno istraživanje: navike kompostiranja", publishedOn: "2026-12-26" };
  const QUESTION = { id: "00000000-0000-4000-8000-0000000000e1", order: 1, kind: "text", text: "Komentar", answerCount: null, options: null, steps: null, mean: null };
  const RESULTS = { ...HEAD, responseCount: 5, questions: [QUESTION] };

  it("reads the list and the totals", async () => {
    expect(await readPublished(answer({ questionnaires: [HEAD] }))).toEqual({ kind: "ok", questionnaires: [HEAD] });
    expect(await readResults(answer(RESULTS), HEAD.id)).toEqual({ kind: "ok", results: RESULTS });
  });
  it("never takes an answer that carries a sheet or a text", async () => {
    expect(await readResults(answer({ ...RESULTS, questions: [{ ...QUESTION, texts: ["ogledni odgovor"] }] }), HEAD.id)).toEqual({ kind: "unavailable" });
    expect(await readPublished(answer({ items: [] }))).toEqual({ kind: "unavailable" });
  });
});
