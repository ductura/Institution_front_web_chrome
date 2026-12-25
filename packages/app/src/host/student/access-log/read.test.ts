// WEB-2113: the tests of src/components/student/access-log-read.test.ts for the host's own copy.
import { describe, expect, it } from "vitest";

import { createApi } from "@/client/api";

import { studentHostHr } from "../i18n/messages.hr.ts";
import { assignmentIdOf, cursorOf, pageHref, readAccessLogPage } from "./read";

// WEB-13 (S-42 over /api/v1). Invented ids and names only.
type Api = ReturnType<typeof createApi>;
const ASSIGNMENT = "00000000-0000-4000-8000-0000000000a1";
const DOCUMENT = "izmisljeni-rad-0001";
const ENTRY = {
  id: "00000000-0000-4000-8000-000000000001",
  at: "2026-11-10T13:10:00.000Z",
  role: "teacher",
  surface: "live_view",
  reader: { givenName: "Ogledna", familyName: "Nastavnica" },
};

const DAY = { date: "2026-11-10", entries: [ENTRY] };

type Call = { id: string; input: unknown };

function fake(answer: (id: string, input: unknown) => unknown, calls: Call[] = []): Api {
  return (async (id: string, input: unknown) => {
    calls.push({ id, input });
    return answer(id, input);
  }) as unknown as Api;
}

const fail = (status: number, code: string) => fake(() => ({ ok: false, status, code }));
const page = (body: object) => fake(() => ({ ok: true, status: 200, body }));

describe("readAccessLogPage", () => {
  it("reads the page of the cursor for the work and groups it into days", async () => {
    const calls: Call[] = [];
    const cursor = { beforeAt: "2026-11-10T13:10:00.000Z", beforeId: ENTRY.id };
    const result = await readAccessLogPage(
      fake(() => ({ ok: true, status: 200, body: { days: [DAY], next: null, continued: true } }), calls),
      DOCUMENT,
      cursor,
    );
    expect(calls).toEqual([{ id: "work.access.get", input: { params: { documentId: DOCUMENT }, query: cursor, body: undefined } }]);
    expect(result.kind).toBe("ok");
    if (result.kind !== "ok") return;
    expect(result.continued).toBe(true);
    expect(result.next).toBeNull();
    expect(result.days).toHaveLength(1);
    expect(result.days[0]?.entries[0]?.from).toBe("14:10");
  });

  it("reads the first page with an empty query when there is no cursor", async () => {
    const calls: Call[] = [];
    await readAccessLogPage(fake(() => ({ ok: true, status: 200, body: { days: [], next: null, continued: false } }), calls), DOCUMENT, null);
    expect(calls[0]?.input).toEqual({ params: { documentId: DOCUMENT }, query: {}, body: undefined });
  });

  it.each([
    [401, "unauthorized", "signedOut"],
    [401, "session_expired", "signedOut"],
    [403, "forbidden", "notFound"],
    [404, "not_found", "notFound"],
    [503, "unavailable", "unavailable"],
    [0, "client_rejected", "unavailable"],
    [200, "unexpected", "unavailable"],
  ])("%i %s reads %s", async (status, code, kind) => {
    expect(await readAccessLogPage(fail(status, code), DOCUMENT, null)).toEqual({ kind });
  });

  it("keeps the next cursor of the page", async () => {
    const next = { beforeAt: "2026-11-10T13:10:00.000Z", beforeId: ENTRY.id };
    const result = await readAccessLogPage(page({ days: [DAY], next, continued: false }), DOCUMENT, null);
    expect(result).toMatchObject({ kind: "ok", next, continued: false });
  });
});

describe("the server's answer through the real client (OC-84)", () => {
  const entry = (n: number, at: string, over: object = {}) => ({ ...ENTRY, id: `00000000-0000-4000-8000-00000000000${n}`, at, ...over });
  const asked: string[] = [];
  const over = (body: unknown, status = 200) => createApi({ baseUrl: "https://ductura.example.invalid", fetchImpl: (async (url: RequestInfo | URL) => {
    asked.push(String(url).replace("https://ductura.example.invalid", ""));
    return Response.json(body, { status });
  }) as typeof fetch });

  it("names an opened declaration and keeps an unknown view and a reader without a name", async () => {
    const days = [
      { date: "2026-11-10", entries: [entry(3, "2026-11-10T13:10:00.000Z", { surface: "declaration" }), entry(2, "2026-11-10T09:00:00.000Z", { surface: "unknown", reader: null })] },
      { date: "2026-11-09", entries: [entry(1, "2026-11-09T09:00:00.000Z")] },
    ];
    const read = await readAccessLogPage(over({ days, next: null, continued: false }), DOCUMENT, null);
    expect(asked.at(-1)).toBe(`/api/v1/works/${DOCUMENT}/access`);
    if (read.kind !== "ok") throw new Error(read.kind);
    expect(read.days.map((day) => [day.key, day.entries.map((row) => row.surface)])).toEqual([["2026-11-10", ["declaration", "unknown"]], ["2026-11-09", ["live_view"]]]);
    expect(read.days[0]!.entries[1]!.reader).toBeNull();
    expect(studentHostHr.accessLog.surfaces.declaration).toBe("Izjava uz rad");
  });

  it("an answer of another shape is unavailable, never an empty log", async () => {
    for (const body of [{ entries: [], next: null, continued: false }, { days: null, next: null, continued: false }]) {
      expect(await readAccessLogPage(over(body), DOCUMENT, null)).toEqual({ kind: "unavailable" });
    }
  });
});

describe("address helpers", () => {
  it("takes only a UUID as the assignment, in lower case", () => {
    expect(assignmentIdOf(ASSIGNMENT.toUpperCase())).toBe(ASSIGNMENT);
    expect(assignmentIdOf("nije-uuid")).toBeNull();
    expect(assignmentIdOf("%E0%A4%A")).toBeNull();
  });

  it("takes the cursor only when both parts are single strings", () => {
    expect(cursorOf({ prije: "a", zapis: "b" })).toEqual({ beforeAt: "a", beforeId: "b" });
    expect(cursorOf({ prije: "a" })).toBeNull();
    expect(cursorOf({ prije: ["a", "b"], zapis: "c" })).toBeNull();
  });

  it("writes the cursor back into the address", () => {
    const here = `/student/radni-prostor/${ASSIGNMENT}/dnevnik-pristupa`;
    expect(pageHref(here, null)).toBe(here);
    expect(pageHref(here, { beforeAt: "2026-11-10T13:10:00.000Z", beforeId: ENTRY.id })).toBe(
      `${here}?prije=2026-11-10T13%3A10%3A00.000Z&zapis=${ENTRY.id}`,
    );
  });
});
