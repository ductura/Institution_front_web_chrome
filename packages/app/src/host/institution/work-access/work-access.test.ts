import { describe, expect, it } from "vitest";

import { createApi } from "../../../../../../src/client/api";
import { PAGES, resolve } from "../../../routes";
import { parseHrDate } from "@ductura/ui";

import { NO_FILTER, queryOf, readTrail, unreadDays, zagrebDayStart, type TrailCall } from "./contract";
import { demoEntries, fakeTrailServer, PERSON, WORK } from "./fake-port";

// NF-A-TRAG-PRISTUPA-WEB: the contract side of "Trag pristupa". Invented people and works only.
describe("queryOf", () => {
  it("sends nothing for no filter and the first page, and the page number only after it", () => {
    expect(queryOf(NO_FILTER, 1)).toEqual({ ok: true, query: {} });
    expect(queryOf(NO_FILTER, 2)).toEqual({ ok: true, query: { page: "2" } });
    for (const page of [0, -1, 1.5, 100_000, Number.NaN]) expect(queryOf(NO_FILTER, page), String(page)).toEqual({ ok: true, query: {} });
  });

  it("trims the work's id and sends a person's id in lowercase", () => {
    expect(queryOf({ ...NO_FILTER, work: `  ${WORK.esej} `, person: ` ${PERSON.ana.toUpperCase()} ` }, 1))
      .toEqual({ ok: true, query: { documentId: WORK.esej, personId: PERSON.ana } });
  });

  it("refuses a malformed person, an over-long work id or one with a control character, and reads nothing", () => {
    expect(queryOf({ ...NO_FILTER, person: "ana" }, 1)).toEqual({ ok: false, problems: ["person"] });
    expect(queryOf({ ...NO_FILTER, person: `${PERSON.ana}x` }, 1)).toEqual({ ok: false, problems: ["person"] });
    expect(queryOf({ ...NO_FILTER, work: "a".repeat(257) }, 1)).toEqual({ ok: false, problems: ["work"] });
    expect(queryOf({ ...NO_FILTER, work: "a".repeat(256) }, 1).ok).toBe(true);
    // 256 code points beyond the BMP are 512 UTF-16 units: still allowed.
    expect(queryOf({ ...NO_FILTER, work: "😀".repeat(256) }, 1).ok).toBe(true);
    expect(queryOf({ ...NO_FILTER, work: "rad\u0007" }, 1)).toEqual({ ok: false, problems: ["work"] });
    // `{ } \ ~` and quotes are a valid id: sent as typed, never cut.
    expect(queryOf({ ...NO_FILTER, work: "rad {1} \\ ~ \"and\"" }, 1)).toEqual({ ok: true, query: { documentId: "rad {1} \\ ~ \"and\"" } });
  });

  it("turns a period of whole days into Zagreb instants, until exclusive at the start of the day after", () => {
    expect(queryOf({ ...NO_FILTER, from: "2026-12-01", to: "2026-12-01" }, 1))
      .toEqual({ ok: true, query: { since: "2026-11-30T23:00:00.000Z", until: "2026-12-01T23:00:00.000Z" } });
    expect(queryOf({ ...NO_FILTER, from: "2026-07-01" }, 1)).toEqual({ ok: true, query: { since: "2026-06-30T22:00:00.000Z" } });
    expect(queryOf({ ...NO_FILTER, to: "2026-12-31" }, 1)).toEqual({ ok: true, query: { until: "2026-12-31T23:00:00.000Z" } });
    // The days the clock changes: the day starts at local midnight either way.
    expect(zagrebDayStart(2026, 3, 29)).toBe("2026-03-28T23:00:00.000Z");
    expect(zagrebDayStart(2026, 3, 30)).toBe("2026-03-29T22:00:00.000Z");
    expect(zagrebDayStart(2026, 10, 25)).toBe("2026-10-24T22:00:00.000Z");
    expect(zagrebDayStart(2026, 10, 26)).toBe("2026-10-25T23:00:00.000Z");
  });

  it("refuses a day that does not exist and a period that ends before it starts", () => {
    expect(queryOf({ ...NO_FILTER, from: "2026-02-30" }, 1)).toEqual({ ok: false, problems: ["from"] });
    expect(queryOf({ ...NO_FILTER, to: "12/01/2026" }, 1)).toEqual({ ok: false, problems: ["to"] });
    expect(queryOf({ ...NO_FILTER, from: "2026-12-02", to: "2026-12-01" }, 1)).toEqual({ ok: false, problems: ["period"] });
    expect(queryOf({ ...NO_FILTER, person: "x", from: "2026-12-02", to: "2026-12-01" }, 3)).toEqual({ ok: false, problems: ["person", "period"] });
  });
});

describe("unreadDays", () => {
  it("a typed day the field could not read, or text changed after a valid day, is a wrong filter, never no limit", () => {
    expect(unreadDays(NO_FILTER, { from: "", to: "" }, parseHrDate)).toEqual([]);
    expect(unreadDays({ ...NO_FILTER, from: "2026-12-05" }, { from: "5. 12. 2026.", to: "" }, parseHrDate)).toEqual([]);
    expect(unreadDays(NO_FILTER, { from: "30. 2. 2026.", to: "  " }, parseHrDate)).toEqual(["from"]);
    expect(unreadDays({ ...NO_FILTER, to: "2026-12-05" }, { from: "", to: "5. 12. 2026" + "x" }, parseHrDate)).toEqual(["to"]);
    expect(unreadDays({ ...NO_FILTER, from: "2026-12-05" }, { from: "6. 12. 2026.", to: "abc" }, parseHrDate)).toEqual(["from", "to"]);
  });
});

describe("readTrail", () => {
  it("reads one page of the trail as the server sends it, newest first", async () => {
    const srv = fakeTrailServer();
    const read = await readTrail(srv.call, {});
    expect(srv.queries).toEqual([{}]);
    expect(read.kind).toBe("ready");
    if (read.kind !== "ready") return;
    expect(read.page.entries).toHaveLength(50);
    expect(read.page.nextPage).toBe(2);
    expect(read.page.entries[0]!.at > read.page.entries[1]!.at).toBe(true);
  });

  it("maps 401, 403, 404, 422, a refused input and 503 to their own refusal, and a dropped connection to unavailable", async () => {
    for (const [status, kind] of [[401, "signedOut"], [403, "denied"], [404, "notFound"], [422, "invalid"], [503, "unavailable"], [500, "unavailable"]] as const) {
      expect(await readTrail(fakeTrailServer({ status }).call, {}), String(status)).toEqual({ kind });
    }
    expect(await readTrail(fakeTrailServer({ throws: true }).call, {})).toEqual({ kind: "unavailable" });
    // Status 0 is the client's: an answer it could not read is unavailable (with a new read), not a wrong filter.
    expect(await readTrail(fakeTrailServer({ status: 0, code: "unexpected" }).call, {})).toEqual({ kind: "unavailable" });
    expect(await readTrail(fakeTrailServer({ status: 0, code: "client_rejected" }).call, {})).toEqual({ kind: "invalid" });
  });

  it("a work or person of another institution is the same 404 as an unknown one", async () => {
    expect(await readTrail(fakeTrailServer().call, { documentId: "rad-druge-ustanove" })).toEqual({ kind: "notFound" });
    expect(await readTrail(fakeTrailServer().call, { personId: "11111111-2222-4333-8444-555555555555" })).toEqual({ kind: "notFound" });
  });

  it("an answer for another page than the one asked, a repeated row or a skipped page is unusable as a whole", async () => {
    const rows = demoEntries(3);
    for (const body of [
      { entries: rows, page: 2, pageSize: 50, nextPage: null },
      { entries: [rows[0], rows[0]], page: 1, pageSize: 50, nextPage: null },
      { entries: rows, page: 1, pageSize: 50, nextPage: 3 },
    ]) expect(await readTrail(fakeTrailServer({ body }).call, {}), JSON.stringify(body).slice(-40)).toEqual({ kind: "unavailable" });
  });
});

describe("through the shared client", () => {
  const answer = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  const call = (fetchImpl: typeof fetch): TrailCall => {
    const api = createApi({ baseUrl: "http://localhost:3100", fetchImpl });
    return (id, input) => api(id, input);
  };

  it("asks GET /api/v1/institution/work-access with the filters as the query", async () => {
    const urls: string[] = [];
    const read = await readTrail(call(async (input, init) => {
      urls.push(String(input instanceof Request ? input.url : input));
      expect((init?.method ?? "GET").toUpperCase()).toBe("GET");
      return answer({ entries: demoEntries(2), page: 2, pageSize: 50, nextPage: null });
    }), { documentId: WORK.esej, personId: PERSON.ana, since: "2026-11-30T23:00:00.000Z", page: "2" });
    expect(read.kind).toBe("ready");
    const url = new URL(urls[0]!);
    expect(url.pathname).toBe("/api/v1/institution/work-access");
    expect(Object.fromEntries(url.searchParams)).toEqual({ documentId: WORK.esej, personId: PERSON.ana, since: "2026-11-30T23:00:00.000Z", page: "2" });
  });

  it("an answer carrying anything the contract does not name, such as a work's text or a count of visits, is never shown", async () => {
    const [row] = demoEntries(1);
    for (const body of [
      { entries: [{ ...row, text: "Izmišljeni tekst rada" }], page: 1, pageSize: 50, nextPage: null },
      { entries: [row], page: 1, pageSize: 50, nextPage: null, total: 1 },
      { entries: [{ ...row, visits: 3 }], page: 1, pageSize: 50, nextPage: null },
    ]) expect(await readTrail(call(async () => answer(body)), {})).toEqual({ kind: "unavailable" });
  });

  it("an answer the client cannot read as JSON is unavailable, not a wrong filter", async () => {
    expect(await readTrail(call(async () => new Response("{nije json", { status: 200, headers: { "content-type": "application/json" } })), {}))
      .toEqual({ kind: "unavailable" });
  });

  it("a 404 from the server reads as not found, never as an empty trail", async () => {
    expect(await readTrail(call(async () => answer({ error: "not_found", code: "not_found", messageKey: "errors.not_found", status: 404 }, 404)), { documentId: "tuđi-rad" }))
      .toEqual({ kind: "notFound" });
  });
});

describe("the route", () => {
  const page = PAGES.find((p) => p.path === "/ustanova/trag-pristupa");
  it("is the administrator's page only", () => {
    expect(page?.roles).toEqual(["admin"]);
    expect(resolve("/ustanova/trag-pristupa", "admin")).toEqual({ kind: "page", page });
    for (const role of ["teacher", "student", null] as const) expect(resolve("/ustanova/trag-pristupa", role).kind, String(role)).toBe("redirect");
  });
});
