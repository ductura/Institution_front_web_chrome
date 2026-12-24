// ANON-OCJENJIVANJE-LOGIKA: the port over createApi with a stand-in transport; invented data only.
import { describe, expect, it } from "vitest";

import { createApi } from "../../../../../../src/client/api";
import { anonymousGradingPort } from "./port";

const ASSIGNMENT = "00000000-0000-4000-8000-0000000000a1";

function port(status: number, body: unknown, asked: string[] = []) {
  return anonymousGradingPort(() => createApi({
    baseUrl: "http://127.0.0.1:1",
    fetchImpl: async (input, init) => {
      const url = new URL(String(input instanceof Request ? input.url : input));
      asked.push(`${init?.method ?? "GET"} ${url.pathname} ${init?.body === undefined || init.body === null ? "" : String(init.body)}`.trim());
      return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
    },
  }));
}

const PATH = `/api/v1/teacher/assignments/${ASSIGNMENT}/anonymous-grading`;
const view = { state: "hidden", changedAt: "2026-12-01T10:00:00.000Z", changedByName: "Ogledna Nastavnica", ungradedCount: 3, worksStarted: true };

describe("anonymous grading port", () => {
  it("reads the state", async () => {
    const asked: string[] = [];
    expect(await port(200, view, asked).read(ASSIGNMENT)).toEqual({ kind: "ready", ...view });
    expect(asked).toEqual([`GET ${PATH}-v2`]);
  });

  it("turns it on and off and reveals", async () => {
    const asked: string[] = [];
    const on = port(200, { changed: true }, asked);
    expect(await on.set(ASSIGNMENT, true)).toEqual({ kind: "done", changed: true });
    expect(await on.set(ASSIGNMENT, false)).toEqual({ kind: "done", changed: true });
    expect(await on.reveal(ASSIGNMENT)).toEqual({ kind: "done", changed: true });
    expect(asked).toEqual([`PUT ${PATH} {"enabled":true}`, `PUT ${PATH} {"enabled":false}`, `POST ${PATH}/reveal`]);
  });

  it.each([
    [401, "unauthorized", "signedOut"],
    [404, "not_found", "notFound"],
    [409, "conflict", "conflict"],
    [503, "unavailable", "unknown"],
  ])("a refused write %i is %s", async (status, code, kind) => {
    expect(await port(status, { code }).set(ASSIGNMENT, true)).toEqual({ kind });
    expect(await port(status, { code }).reveal(ASSIGNMENT)).toEqual({ kind });
  });

  it("a failed read is never a state", async () => {
    expect(await port(404, { code: "not_found" }).read(ASSIGNMENT)).toEqual({ kind: "notFound" });
    expect(await port(401, { code: "unauthorized" }).read(ASSIGNMENT)).toEqual({ kind: "signedOut" });
    expect(await port(503, { code: "unavailable" }).read(ASSIGNMENT)).toEqual({ kind: "unavailable" });
    expect(await port(200, { state: "shown" }).read(ASSIGNMENT)).toEqual({ kind: "unavailable" });
  });
});
