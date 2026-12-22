import { describe, expect, it, vi } from "vitest";

import { defaultPeriod, periodProblem, queryOf, readOperatorLog, type OperatorLogEntry } from "./read";
import { filterRows, institutionOptions, isFiltering, NO_FILTER, pageOf, rowsOf } from "./view";

const baseUrl = "https://ductura.example.invalid";
const INST_A = "11111111-1111-4111-8111-111111111111";
const INST_B = "22222222-2222-4222-8222-222222222222";
const entry = (seq: number, over: object = {}): OperatorLogEntry => ({
  seq, at: "2026-12-10T10:00:00.000Z", actorKind: "account" as const, actorId: null, actorRole: "operator", actorName: { givenName: "Ana", familyName: "Test" },
  systemJob: null, action: "log_read", subjectKind: "none", subjectId: null, requestId: null, sessionId: null, deviceLabel: null, ...over,
} as OperatorLogEntry);
const period = { from: "2026-12-01", to: "2026-12-10" };

describe("dnevnik radnji operatera: čitanje", () => {
  it("šalje cijele dane kao trenutke sa Z i stranicu nakon zadnjeg zapisa", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => Response.json({ entries: [entry(2)], next: null }));
    const result = await readOperatorLog(period, { baseUrl, fetchImpl, after: 41 });
    expect(result).toEqual({ kind: "ready", data: { entries: [entry(2)], next: null } });
    const url = new URL(String((fetchImpl.mock.calls[0] as [URL])[0]));
    expect(url.pathname).toBe("/api/v1/ops/action-log");
    expect(url.searchParams.get("from")).toBe("2026-11-30T23:00:00.000Z");
    expect(url.searchParams.get("to")).toBe("2026-12-10T22:59:59.999Z");
    expect(url.searchParams.get("after")).toBe("41");
  });

  it.each([401, 403])("ne prikazuje zapise uz odgovor %s", async (status) => {
    await expect(readOperatorLog(period, { baseUrl, fetchImpl: async () => Response.json({ entries: [entry(1)], next: null }, { status }) })).resolves.toEqual({ kind: "denied" });
  });

  it("odbija polje izvan ugovora, prazan odgovor i mrežnu grešku (nikad kao prazan popis)", async () => {
    await expect(readOperatorLog(period, { baseUrl, fetchImpl: async () => Response.json({ entries: [entry(1, { email: "x" })], next: null }) })).resolves.toEqual({ kind: "unavailable" });
    await expect(readOperatorLog(period, { baseUrl, fetchImpl: async () => new Response(null, { status: 200 }) })).resolves.toEqual({ kind: "unavailable" });
    await expect(readOperatorLog(period, { baseUrl, fetchImpl: async () => { throw new Error("offline"); } })).resolves.toEqual({ kind: "unavailable" });
  });

  it("neispravno razdoblje ne šalje ništa", async () => {
    const fetchImpl = vi.fn<typeof fetch>();
    await expect(readOperatorLog({ from: "2026-12-10", to: "2026-12-01" }, { baseUrl, fetchImpl })).resolves.toEqual({ kind: "invalid" });
    await expect(readOperatorLog({ from: "2026-02-30", to: "2026-03-01" }, { baseUrl, fetchImpl })).resolves.toEqual({ kind: "invalid" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("razdoblje: prazno, obrnuto, predugo i zadano", () => {
    expect(periodProblem({ from: "", to: "2026-12-01" })).toBe("missing");
    expect(periodProblem({ from: "2026-12-02", to: "2026-12-01" })).toBe("order");
    expect(periodProblem({ from: "2025-01-01", to: "2026-12-01" })).toBe("long");
    expect(periodProblem(period)).toBeNull();
    expect(defaultPeriod(new Date("2026-12-13T08:00:00.000Z"))).toEqual({ from: "2026-12-07", to: "2026-12-13" });
    expect(queryOf({ from: "2026-12-13", to: "2026-12-13" }).to).toBe("2026-12-13T22:59:59.999Z");
  });

  it.each([
    ["2026-12-13T22:59:59.999Z", "2026-12-07", "2026-12-13"],
    ["2026-12-13T23:00:00.000Z", "2026-12-08", "2026-12-14"],
    ["2026-07-01T21:59:59.999Z", "2026-06-25", "2026-07-01"],
    ["2026-07-01T22:00:00.000Z", "2026-06-26", "2026-07-02"],
    ["2026-12-31T23:30:00.000Z", "2026-12-26", "2027-01-01"],
    // The week holds the change of the clock: still seven calendar days.
    ["2026-03-29T22:30:00.000Z", "2026-03-24", "2026-03-30"],
    ["2026-10-25T23:30:00.000Z", "2026-10-20", "2026-10-26"],
  ])("danas u %s je dan po satu ustanove", (now, from, to) => {
    expect(defaultPeriod(new Date(now))).toEqual({ from, to });
  });

  it.each([
    ["zimski dan", "2026-12-10", "2026-12-09T23:00:00.000Z", "2026-12-10T22:59:59.999Z", 24],
    ["ljetni dan", "2026-07-10", "2026-07-09T22:00:00.000Z", "2026-07-10T21:59:59.999Z", 24],
    ["dan prelaska na ljetno vrijeme", "2026-03-29", "2026-03-28T23:00:00.000Z", "2026-03-29T21:59:59.999Z", 23],
    ["dan prelaska na zimsko vrijeme", "2026-10-25", "2026-10-24T22:00:00.000Z", "2026-10-25T22:59:59.999Z", 25],
  ])("%s traje od ponoći do ponoći ustanove", (_, day, from, to, hours) => {
    const query = queryOf({ from: day, to: day });
    expect(query).toEqual({ from, to });
    expect((Date.parse(query.to) + 1 - Date.parse(query.from)) / 3_600_000).toBe(hours);
  });

  it("susjedni dani se dodiruju, bez rupe i preklapanja, i oko pomicanja sata", () => {
    for (const [day, next] of [["2026-03-28", "2026-03-29"], ["2026-03-29", "2026-03-30"], ["2026-10-24", "2026-10-25"], ["2026-10-25", "2026-10-26"]] as const) {
      expect(Date.parse(queryOf({ from: next, to: next }).from) - Date.parse(queryOf({ from: day, to: day }).to)).toBe(1);
    }
  });
});

describe("dnevnik radnji operatera: nepoznata vrsta (ARH-S9d)", () => {
  it("ne ruši popis i nosi opći naziv", async () => {
    const answer = await readOperatorLog(period, { baseUrl, fetchImpl: async () => Response.json({ entries: [entry(2, { action: "brand_new_kind" }), entry(1)], next: null }) });
    expect(answer.kind).toBe("ready");
    const rows = answer.kind === "ready" ? rowsOf(answer.data.entries) : [];
    expect(rows.map((r) => [r.actionKey, r.action])).toEqual([["other", "Druga zabilježena radnja"], ["log_read", "Čitanje dnevnika"]]);
  });
});

describe("dnevnik radnji operatera: prikaz", () => {
  const rows = rowsOf([
    entry(1, { action: "deadline_changed", subjectKind: "institution", subjectId: INST_A }),
    entry(3, { action: "log_read", subjectKind: "institution", subjectId: INST_B, actorRole: null, actorName: null }),
    entry(2, { action: "job_failed", actorKind: "system", actorRole: null, actorName: null, systemJob: "backup" }),
  ]);

  it("sortira od najnovijeg, imenuje izvršitelja i predmet bez osobnih podataka", () => {
    expect(rows.map((r) => r.seq)).toEqual([3, 2, 1]);
    expect(rows[0]?.actor).toBe("uloga nije poznata");
    expect(rows[1]?.actor).toBe("Sustav: sigurnosna kopija");
    expect(rows[2]?.actor).toBe("Ana Test (operater)");
    expect(rows[2]?.subject).toBe("Ustanova 11111111");
  });

  it("filtrira po ustanovi i radnji; tuđa ustanova daje prazan popis, ne sve", () => {
    expect(filterRows(rows, { ...NO_FILTER, institution: INST_A }).map((r) => r.seq)).toEqual([1]);
    expect(filterRows(rows, { ...NO_FILTER, institution: INST_A, what: "log_read" })).toEqual([]);
    expect(filterRows(rows, { ...NO_FILTER, what: "job_failed" }).map((r) => r.seq)).toEqual([2]);
    expect(filterRows(rows, { ...NO_FILTER, institution: "33333333-3333-4333-8333-333333333333" })).toEqual([]);
    expect(filterRows(rows, NO_FILTER)).toHaveLength(3);
    expect(isFiltering(NO_FILTER)).toBe(false);
    expect(institutionOptions(rows).map((o) => o.value)).toEqual([INST_A, INST_B]);
  });

  it("ARH-E8: filtri predmeta i osobe iz bivšeg dnevnika konzole; osoba ne razlikuje velika slova ni dijakritike i ne pogađa redak bez imena", () => {
    const people = rowsOf([
      entry(4, { actorName: { givenName: "Đuro", familyName: "Čakić" }, subjectKind: "account", subjectId: INST_A }),
      entry(5, { subjectKind: "institution", subjectId: INST_B }),
    ]);
    expect(filterRows(rows, { ...NO_FILTER, subject: "institution" }).map((r) => r.seq)).toEqual([3, 1]);
    expect(filterRows(people, { ...NO_FILTER, person: "  djuro " })).toEqual([]);
    expect(filterRows(people, { ...NO_FILTER, person: "CAKIC" }).map((r) => r.seq)).toEqual([4]);
    expect(filterRows(people, { ...NO_FILTER, person: "ana", subject: "institution" }).map((r) => r.seq)).toEqual([5]);
    expect(filterRows(rows, { ...NO_FILTER, person: "sustav" })).toEqual([]);
    expect(isFiltering({ ...NO_FILTER, person: "  " })).toBe(false);
    expect(isFiltering({ ...NO_FILTER, subject: "account" })).toBe(true);
  });

  it("stranica je ograničena i vraća se u raspon", () => {
    const many = Array.from({ length: 60 }, (_, i) => i);
    expect(pageOf(many, 3)).toMatchObject({ page: 3, pages: 3, from: 51, to: 60 });
    expect(pageOf(many, 99).page).toBe(3);
    expect(pageOf([], 1)).toMatchObject({ pages: 1, from: 0, to: 0, total: 0 });
  });
});
