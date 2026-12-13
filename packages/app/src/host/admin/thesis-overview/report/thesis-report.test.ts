import { describe, expect, it } from "vitest";

import { thesisReportMessages as t } from "./messages.hr";
import { asYearFilter, cellText, isEmptyReport, parseCell, parseReport, queryOf, yearOptions } from "./model";
import { CSV_PATH, csvFileName, readReport, readReportCsv } from "./read";

const body = (over: Record<string, unknown> = {}) => ({
  minimumGroup: 5,
  academicYears: [{ academicYear: "2026/2027", works: 12, submitted: "<5", defended: null, courses: 7, activeAssignments: 5 }, { academicYear: "2025/2026", works: 40, submitted: 30, defended: 22, courses: 9, activeAssignments: 6 }],
  workTypes: [{ workType: "bachelor_thesis", works: 8, submitted: "<5", defended: null }],
  stages: [{ stage: "defended", works: 5 }],
  examTerms: [{ name: "Izmišljeni zimski rok", startsOn: "2027-02-01", works: "<5", defended: 6 }],
  ...over,
});
const json = (b: unknown, status = 200) => async () => Response.json(b, { status });

describe("model izvješća za dekanat", () => {
  it("razlikuje broj, '<5' i zadržano (null) i ne zbraja ništa", () => {
    const r = parseReport(body())!;
    expect(r.academicYears[0]).toMatchObject({ works: { kind: "count", n: 12 }, submitted: { kind: "small" }, defended: { kind: "withheld" } });
    expect(cellText({ kind: "small" }, t)).toBe("<5");
    expect(cellText({ kind: "withheld" }, t)).toBe("x");
    expect(cellText({ kind: "count", n: 1234 }, t)).toMatch(/^1\D?234$/);
  });
  it("loš oblik je null, a ne prazno izvješće", () => {
    for (const bad of [null, [], "x", {}, body({ minimumGroup: 3 }), body({ academicYears: "x" }), body({ workTypes: [{ workType: "x", works: 5, submitted: 5, defended: 5 }] }),
      body({ stages: [{ stage: "defended", works: 4 }] }), body({ stages: [{ stage: "defended", works: 5.5 }] }), body({ stages: [{ stage: "defended", works: "7" }] }),
      body({ stages: [{ stage: "defended" }] }), body({ examTerms: [{ name: "", startsOn: "2027-02-01", works: 5, defended: 5 }] }),
      body({ examTerms: [{ name: "a", startsOn: "1.2.2027.", works: 5, defended: 5 }] }), body({ academicYears: [{ academicYear: "2026", works: 5, submitted: 5, defended: 5, courses: 5, activeAssignments: 5 }] })]) {
      expect(parseReport(bad)).toBeNull();
    }
    expect(parseCell(0)).toBeNull();
    expect(parseCell(4)).toBeNull();
    expect(parseCell(undefined)).toBeNull();
  });
  it("prazne liste su ispravno izvješće bez podataka", () => {
    const r = parseReport(body({ academicYears: [], workTypes: [], stages: [], examTerms: [] }))!;
    expect(isEmptyReport(r)).toBe(true);
    expect(isEmptyReport(parseReport(body())!)).toBe(false);
  });
  it("filtar šalje samo godinu ugovorenog oblika", () => {
    expect(asYearFilter("2026/2027")).toBe("2026/2027");
    expect(asYearFilter("x")).toBe("");
    expect(queryOf("")).toEqual({});
    expect(queryOf("2026/2027")).toEqual({ academicYear: "2026/2027" });
    expect(yearOptions(parseReport(body())!)).toEqual(["2026/2027", "2025/2026"]);
  });
  it("poruke nemaju imena, trošak, asistenta, rizik ni rang", () => {
    expect(JSON.stringify(t)).not.toMatch(/asistent|trošak|rizik|sumnj|rang|postotak|ime i prezime/i);
  });
});

describe("čitanje izvješća", () => {
  const options = (handler: (url: URL) => Promise<Response>) => ({ baseUrl: "http://localhost", fetchImpl: (async (input: RequestInfo | URL, init?: RequestInit) => handler(new URL(new Request(input, init).url))) as typeof fetch });
  it("čita izvješće i šalje godinu kao upit", async () => {
    const urls: string[] = [];
    const r = await readReport("2026/2027", options(async (u) => { urls.push(u.pathname + u.search); return Response.json(body()); }));
    expect(r.kind).toBe("ready");
    expect(urls).toEqual(["/api/v1/institution/thesis-overview/report?academicYear=2026%2F2027"]);
  });
  it("401, 403 i 503 su zasebna stanja i nikad djelomično izvješće", async () => {
    const err = (status: number) => ({ error: "x", code: status === 401 ? "unauthorized" : status === 403 ? "forbidden" : "unavailable", messageKey: "errors.x", status });
    expect((await readReport("", options(json(err(401), 401)))).kind).toBe("signedOut");
    expect((await readReport("", options(json(err(403), 403)))).kind).toBe("denied");
    expect((await readReport("", options(json(err(503), 503)))).kind).toBe("unavailable");
    expect((await readReport("", options(json({ minimumGroup: 5 })))).kind).toBe("unavailable");
    expect((await readReport("", options(async () => { throw new Error("mreža"); }))).kind).toBe("unavailable");
  });
});

describe("CSV izvješća", () => {
  const csv = (status = 200, type = "text/csv; charset=utf-8", text = "a,b\n1,2\n") => (async () => new Response(status === 200 ? text : "{}", { status, headers: { "content-type": type } })) as unknown as typeof fetch;
  it("traži isti filtar i vraća bajtove s poštenim imenom", async () => {
    let seen = "";
    const r = await readReportCsv("2026/2027", (async (u: URL) => { seen = u.pathname + u.search; return new Response("a\n", { headers: { "content-type": "text/csv" } }); }) as unknown as typeof fetch);
    expect(seen).toBe(`${CSV_PATH}?academicYear=2026%2F2027`);
    expect(r).toMatchObject({ kind: "ready", fileName: "izvjesce-za-dekanat-2026-2027.csv" });
    expect(csvFileName("")).toBe("izvjesce-za-dekanat.csv");
  });
  it("greška, prazan odgovor i drugi tip nisu datoteka", async () => {
    expect((await readReportCsv("", csv(503))).kind).toBe("unavailable");
    expect((await readReportCsv("", csv(401))).kind).toBe("signedOut");
    expect((await readReportCsv("", csv(403))).kind).toBe("denied");
    expect((await readReportCsv("", csv(200, "text/html"))).kind).toBe("unavailable");
    expect((await readReportCsv("", csv(200, "text/csv", ""))).kind).toBe("unavailable");
    expect((await readReportCsv("", (async () => { throw new Error("x"); }) as unknown as typeof fetch)).kind).toBe("unavailable");
  });
});
