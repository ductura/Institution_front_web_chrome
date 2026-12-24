import { describe, expect, it } from "vitest";

import { escalateReport, readReports, setReportStatus, type ReportsData } from "./read";
import { reportRows } from "./view";

const baseUrl = "https://ductura.example.invalid";
const report = (n: number, over: Partial<ReportsData["reports"][number]> = {}): ReportsData["reports"][number] => ({
  reference: `PR-00000000A${n}`, category: "technical", routedTo: "network_engineer", courseId: null, description: `Ogledni opis ${n}`,
  route: "/student", appVersion: "1.2.3", browser: { family: "chromium", major: 130 }, syncState: null,
  createdAt: `2026-11-2${n}T09:00:00.000Z`, status: "received", statusChangedAt: null, statusChangedByRole: null, statusChangedByMe: false, ...over,
});
const demo: ReportsData = { truncated: false, reports: [report(1), report(2, { category: "account", routedTo: "institution_admin" })] };

describe("prijave problema (NF-7 OA-7)", () => {
  it("čita popis kroz ugovor, redovi idu od najnovije", async () => {
    const calls: string[] = [];
    const fetchImpl = async (url: URL | RequestInfo, init?: RequestInit) => { calls.push(`${init?.method} ${new URL(String(url)).pathname}`); return Response.json(demo); };
    const got = await readReports({ baseUrl, fetchImpl });
    expect(got).toEqual({ kind: "ok", value: demo });
    expect(calls).toEqual(["GET /api/v1/problem-reports"]);
    expect(reportRows(demo.reports).map((r) => [r.n, r.reference, r.category, r.handler])).toEqual([
      [1, "PR-00000000A2", "Račun i uloge", "administrator fakulteta"],
      [2, "PR-00000000A1", "Tehnički problem", "mrežni inženjer"],
    ]);
  });

  it("prazan popis je učitan s nula prijava; 401 i 403 su 'nema ovlasti'; ostalo 'nedostupno'", async () => {
    await expect(readReports({ baseUrl, fetchImpl: async () => Response.json({ reports: [], truncated: false }) })).resolves.toEqual({ kind: "ok", value: { reports: [], truncated: false } });
    for (const status of [401, 403]) await expect(readReports({ baseUrl, fetchImpl: async () => Response.json({}, { status }) })).resolves.toEqual({ kind: "denied" });
    await expect(readReports({ baseUrl, fetchImpl: async () => Response.json({}, { status: 503 }) })).resolves.toEqual({ kind: "unavailable" });
    await expect(readReports({ baseUrl, fetchImpl: async () => { throw new Error("offline"); } })).resolves.toEqual({ kind: "unavailable" });
  });

  it("promjena stanja šalje samo novo stanje na oznaku prijave", async () => {
    const seen: { url: string; body: unknown }[] = [];
    const fetchImpl = async (url: URL | RequestInfo, init?: RequestInit) => {
      seen.push({ url: new URL(String(url)).pathname, body: JSON.parse(String(init?.body)) });
      return Response.json({ reference: "PR-00000000A1", status: "resolved", statusChangedAt: "2026-11-24T08:00:00.000Z" });
    };
    await expect(setReportStatus("PR-00000000A1", "resolved", { baseUrl, fetchImpl })).resolves.toMatchObject({ kind: "done", result: { body: { status: "resolved", statusChangedAt: "2026-11-24T08:00:00.000Z" } } });
    expect(seen).toEqual([{ url: "/api/v1/problem-reports/PR-00000000A1/status", body: { status: "resolved" } }]);
  });

  it("promjena: 403 i 404 su sigurna odbijanja, 503 i prekid veze nepotvrđen ishod", async () => {
    const answer = (status: number) => ({ baseUrl, fetchImpl: async () => Response.json({}, { status }) });
    await expect(setReportStatus("PR-00000000A1", "resolved", answer(403))).resolves.toMatchObject({ kind: "refused", status: 403 });
    await expect(setReportStatus("PR-00000000A1", "resolved", answer(404))).resolves.toMatchObject({ kind: "refused", status: 404 });
    await expect(setReportStatus("PR-00000000A1", "resolved", answer(503))).resolves.toEqual({ kind: "unconfirmed" });
    await expect(setReportStatus("PR-00000000A1", "resolved", { baseUrl, fetchImpl: async () => { throw new Error("offline"); } })).resolves.toEqual({ kind: "unconfirmed" });
  });
});

describe("eskalacija prijave u incident", () => {
  it("otvara incident s oznakom i vrstom, bez opisa studenta", async () => {
    const seen: { url: string; body: Record<string, unknown> }[] = [];
    const fetchImpl = async (url: URL | RequestInfo, init?: RequestInit) => {
      seen.push({ url: new URL(String(url)).pathname, body: JSON.parse(String(init?.body)) });
      return Response.json({ incidentId: "0b0d7a52-1111-4222-8333-444455556666", institutionId: null, alarmId: null, state: "investigating", publicMessage: null, openedAt: "2026-12-01T09:00:00.000Z", updatedAt: "2026-12-01T09:00:00.000Z", resolvedAt: null });
    };
    await expect(escalateReport("PR-00000000A1", "Tehnički problem", { baseUrl, fetchImpl })).resolves.toMatchObject({ kind: "done", result: { body: { incidentId: "0b0d7a52-1111-4222-8333-444455556666" } } });
    expect(seen).toHaveLength(1);
    expect(seen[0]!.url).toBe("/api/v1/ops/incidents");
    expect(seen[0]!.body).toMatchObject({ state: "investigating", publicMessage: null, institutionId: null, alarmId: null });
    expect(String(seen[0]!.body.note)).toContain("PR-00000000A1");
    expect(JSON.stringify(seen[0]!.body)).not.toContain("Ogledni opis");
  });

  it("401 i 403 su sigurna odbijanja, ostalo i prekid veze nepotvrđen ishod", async () => {
    for (const status of [401, 403]) await expect(escalateReport("PR-00000000A1", "x", { baseUrl, fetchImpl: async () => Response.json({}, { status }) })).resolves.toMatchObject({ kind: "refused", status });
    await expect(escalateReport("PR-00000000A1", "x", { baseUrl, fetchImpl: async () => Response.json({}, { status: 500 }) })).resolves.toEqual({ kind: "unconfirmed" });
    await expect(escalateReport("PR-00000000A1", "x", { baseUrl, fetchImpl: async () => { throw new Error("offline"); } })).resolves.toEqual({ kind: "unconfirmed" });
  });

  it("ponovna eskalacija iste prijave nakon nepoznatog ishoda nosi isti ključ, druga prijava i odbijanje novi", async () => {
    const keys: string[] = [];
    const send = (reference: string, status: number) => escalateReport(reference, "x", { baseUrl, fetchImpl: async (_url, init) => {
      keys.push((JSON.parse(String(init?.body)) as { requestKey: string }).requestKey);
      return Response.json({}, { status });
    } });
    await send("PR-00000000B1", 503); await send("PR-00000000B1", 422); await send("PR-00000000B1", 503); await send("PR-00000000B2", 503);
    expect(keys[1]).toBe(keys[0]);
    expect(new Set(keys).size).toBe(3);
  });

  it("a refusal after a lost answer stays unconfirmed: the first attempt may have opened the incident", async () => {
    const send = (reference: string, status: number) => escalateReport(reference, "x", { baseUrl, fetchImpl: async () => Response.json({}, { status }) });
    for (const [reference, status] of [["PR-00000000C1", 422], ["PR-00000000C2", 403], ["PR-00000000C3", 401]] as const) {
      await expect(send(reference, 503)).resolves.toEqual({ kind: "unconfirmed" });
      await expect(send(reference, status)).resolves.toMatchObject({ kind: "refused", status, unconfirmed: true });
    }
  });
});
