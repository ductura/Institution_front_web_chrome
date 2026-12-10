// @vitest-environment jsdom
// The list read through the real client (createApi, contract check included), not a double: the answer SRV sends for
// student.questionnaires.get (server/contracts/vectors/student.questionnaires.get.json, vector "open") is read as a list,
// and an answer outside the contract is never taken for an empty list.
import { describe, expect, it } from "vitest";

import { createApi } from "@/client/api";
import { readList } from "./read";

const OPEN = {
  questionnaires: [
    {
      id: "00000000-0000-4000-8000-0000000000b1",
      courseId: "00000000-0000-4000-8000-0000000000c1",
      title: "Izmišljeno istraživanje: navike kompostiranja",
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
