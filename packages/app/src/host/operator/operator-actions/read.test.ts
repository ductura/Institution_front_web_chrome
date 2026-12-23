import { describe, expect, it } from "vitest";

import { readOperatorActions, type OperatorActionsData } from "./read";
import { filterRows, NO_FILTER, rowsOf } from "./view";

// ARH-E8 (D-199): the institution's view of operator actions. Ids are invented.
const baseUrl = "https://ductura.example.invalid";
const OWN = "00000000-0000-4000-8000-00000000000a";
const OTHER = "00000000-0000-4000-8000-00000000000b";
const entry = (n: number, over: Partial<OperatorActionsData["entries"][number]> = {}): OperatorActionsData["entries"][number] => ({
  entryId: `00000000-0000-4000-8000-0000000001${String(n).padStart(2, "0")}`,
  operatorId: "abcdef12-0000-4000-8000-000000000001",
  action: "sign_in",
  outcome: "succeeded",
  at: `2026-12-${String(10 + n).padStart(2, "0")}T09:00:00.000Z`,
  institutionId: OWN,
  ...over,
});
const demo: OperatorActionsData = { truncated: false, entries: [entry(1), entry(2, { action: "support_access", outcome: "refused" })] };

describe("radnje operatera na ustanovi (ARH-E8, D-199)", () => {
  it("čita samo institution.operator-actions-second.get kroz /api/v1 i ne šalje ustanovu", async () => {
    const calls: string[] = [];
    const fetchImpl = async (url: URL | RequestInfo, init?: RequestInit) => { calls.push(`${init?.method} ${new URL(String(url)).pathname}${new URL(String(url)).search}`); return Response.json(demo); };
    await expect(readOperatorActions({ baseUrl, fetchImpl })).resolves.toEqual({ kind: "ready", data: demo });
    expect(calls).toEqual(["GET /api/v1/institution/operator-actions-v2"]);
  });

  it("odgovor s zapisima druge ustanove se ne prikazuje", async () => {
    const mixed = { truncated: false, entries: [entry(1), entry(2, { institutionId: OTHER })] };
    await expect(readOperatorActions({ baseUrl, fetchImpl: async () => Response.json(mixed) })).resolves.toEqual({ kind: "unavailable" });
  });

  it.each([401, 403])("odgovor %s je 'nema ovlasti'", async (status) => {
    await expect(readOperatorActions({ baseUrl, fetchImpl: async () => Response.json({ error: "forbidden" }, { status }) })).resolves.toEqual({ kind: "denied" });
  });

  it("greška poslužitelja, mreže ili odgovor izvan ugovora je 'nedostupno'", async () => {
    await expect(readOperatorActions({ baseUrl, fetchImpl: async () => Response.json({ error: "unavailable" }, { status: 503 }) })).resolves.toEqual({ kind: "unavailable" });
    await expect(readOperatorActions({ baseUrl, fetchImpl: async () => { throw new Error("offline"); } })).resolves.toEqual({ kind: "unavailable" });
    await expect(readOperatorActions({ baseUrl, fetchImpl: async () => Response.json({ ...demo, entries: [{ ...demo.entries[0], operatorName: "x" }] }) })).resolves.toEqual({ kind: "unavailable" });
  });

  it("redovi idu od najnovijeg, riječima, a operater je samo kratka oznaka", () => {
    expect(rowsOf(demo.entries).map((r) => [r.action, r.outcome, r.operator])).toEqual([
      ["Obrada prijave problema", "Odbijeno", "Operater abcdef12"],
      ["Korištenje koda za administraciju", "Uspjelo", "Operater abcdef12"],
    ]);
  });

  it("filtri radnje i ishoda se zbrajaju", () => {
    const rows = rowsOf(demo.entries);
    expect(filterRows(rows, NO_FILTER)).toHaveLength(2);
    expect(filterRows(rows, { what: "sign_in", outcome: "" }).map((r) => r.action)).toEqual(["Korištenje koda za administraciju"]);
    expect(filterRows(rows, { what: "sign_in", outcome: "refused" })).toEqual([]);
  });
});
