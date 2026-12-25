// ARH-S8c: the server answers a record held back with the students' names like one that is not there (404);
// the receipt of the same work tells the two apart. Contract vectors only; no network.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import vectors from "../../../../../../../src/client/migration-contract-vectors.generated.json";
import { eventLogReader, recordWithheld } from "./read";

type Vector = { route: string; name: string; response: { status: number; body?: unknown } };
const answer = (route: string, name: string): Response => {
  const found = (vectors as unknown as Vector[]).find((v) => v.route === route && v.name === name);
  if (!found) throw new Error(`Missing contract vector: ${route}/${name}`);
  return new Response(JSON.stringify(found.response.body), { status: found.response.status, headers: { "content-type": "application/json" } });
};
const DOC = "izmisljeni-rad-0001";
const BASE = "https://ductura.invalid";
// The client takes the address of the server from the page.
beforeEach(() => { vi.stubGlobal("location", { origin: BASE }); });
afterEach(() => { vi.unstubAllGlobals(); });

/** The record is not found; the first receipt answers `first`, the second one `second`. */
function server(first: string, second = "unavailable") {
  const asked: string[] = [];
  const fetchImpl = (async (input: RequestInfo | URL) => {
    const path = new URL(input instanceof Request ? input.url : String(input), BASE).pathname;
    asked.push(path);
    if (path.includes("/replay")) return answer("teacher.work.get", "not-found");
    if (path.endsWith("/submission-v2")) return answer("teacher.submission-receipt-second.get", second);
    if (path.endsWith("/submission")) return answer("teacher.submission-receipt.get", first);
    if (path.endsWith(DOC)) return answer("teacher.work.get", "middle-work");
    throw new Error(`Unexpected request: ${path}`);
  }) as typeof fetch;
  return { asked, fetchImpl };
}

describe("a record that is not found", () => {
  it("is withheld when the receipt of the work opens with the students' names", async () => {
    const { fetchImpl } = server("unavailable", "zadrzano");
    expect(await recordWithheld(DOC, { fetchImpl })).toBe(true);
    expect(await eventLogReader(() => true, { fetchImpl })(DOC)).toEqual({ kind: "withheld" });
  });

  it("is unavailable when nothing says that the names are not shown", async () => {
    for (const { fetchImpl, asked } of [server("none"), server("unavailable", "unavailable")]) {
      expect(await recordWithheld(DOC, { fetchImpl })).toBe(false);
      expect(await eventLogReader(() => true, { fetchImpl })(DOC)).toEqual({ kind: "unavailable" });
      expect(asked.some((path) => path.endsWith("/submission"))).toBe(true);
    }
  });
});

describe("the restores of a record", () => {
  const work = "dokument-izmisljeni-zv-1";
  /** The first page of the record with one restore marked on the segment `hash`. */
  const reader = (hash: (head: string) => string) => eventLogReader(() => true, { fetchImpl: (async (input: RequestInfo | URL) => {
    const path = new URL(input instanceof Request ? input.url : String(input), BASE).pathname;
    if (!path.includes("/replay")) return answer("teacher.submission-receipt.get", "none");
    const page = await answer("evidence.replay.post", "first-page").json() as { head: { segmentHash: string } };
    const restores = { [hash(page.head.segmentHash)]: { kind: "restore", revision: 5, restoredFromRevision: 2 } };
    return new Response(JSON.stringify({ ...page, restores }), { status: 200, headers: { "content-type": "application/json" } });
  }) as typeof fetch })(work);

  it("reach the log with the record", async () => {
    const read = await reader((head) => head);
    expect(read.kind === "ready" && Object.values(read.restores ?? {})).toEqual([{ kind: "restore", revision: 5, restoredFromRevision: 2 }]);
  });

  it("refuse the record when a mark names a segment that is not in it", async () => {
    expect(await reader(() => "ab".repeat(32))).toEqual({ kind: "unavailable" });
  });
});
