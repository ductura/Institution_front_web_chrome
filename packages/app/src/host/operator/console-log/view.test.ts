import { describe, expect, it } from "vitest";

import { consoleLogMessages as t } from "./messages.hr";
import { entry } from "./fixtures";
import { defaultDays, filterRows, isFiltering, NO_FILTER, periodOf, rowsOf } from "./view";

const entries = [
  entry(1, { action: "login_succeeded", subjectKind: "account" }),
  entry(2, { actorName: { givenName: "Božo", familyName: "Čorić" }, actorRole: "network_engineer", action: "network_tool_run", subjectKind: "network_tool_run" }),
  entry(3, { actorKind: "system", actorId: null, actorRole: null, actorName: null, systemJob: "backup", action: "job_completed", subjectKind: "none" }),
];

describe("dnevnik radnji konzole: prikaz", () => {
  it("najnovije prvo, s imenom i ulogom, a sustav kao posao", () => {
    const rows = rowsOf(entries);
    expect(rows.map((r) => r.id)).toEqual([3, 2, 1]);
    expect(rows[0]!).toMatchObject({ actor: "Sustav (sigurnosna kopija)", subject: t.noSubject, person: null });
    expect(rows[1]!.actor).toBe("Božo Čorić (mrežni inženjer)");
    expect(rows[2]!).toMatchObject({ action: "Prijava", subject: "Račun" });
  });

  it("izvršitelj bez imena i uloge nije prazan redak", () => {
    expect(rowsOf([entry(9, { actorName: null, actorRole: null })])[0]!.actor).toBe(t.unknownActor);
    expect(rowsOf([entry(9, { actorName: null })])[0]!.actor).toBe("operater");
  });

  it("filtrira po osobi (bez obzira na velika slova i dijakritike), vrsti i predmetu, a svi filteri se zbrajaju", () => {
    const rows = rowsOf(entries);
    expect(filterRows(rows, NO_FILTER)).toHaveLength(3);
    expect(filterRows(rows, { ...NO_FILTER, person: "bozo coric" }).map((r) => r.id)).toEqual([2]);
    expect(filterRows(rows, { ...NO_FILTER, person: "ana" }).map((r) => r.id)).toEqual([1]);
    expect(filterRows(rows, { ...NO_FILTER, action: "job_completed" }).map((r) => r.id)).toEqual([3]);
    expect(filterRows(rows, { ...NO_FILTER, subject: "network_tool_run" }).map((r) => r.id)).toEqual([2]);
    expect(filterRows(rows, { person: "ana", action: "network_tool_run", subject: "" })).toEqual([]);
  });

  it("filter osobe nikad ne odgovara retku bez imena (sustav)", () => {
    expect(filterRows(rowsOf(entries), { ...NO_FILTER, person: "sustav" })).toEqual([]);
    expect(filterRows(rowsOf(entries), { ...NO_FILTER, person: "   " })).toHaveLength(3);
  });

  it("zna je li neki filter postavljen", () => {
    expect(isFiltering(NO_FILTER)).toBe(false);
    expect(isFiltering({ ...NO_FILTER, person: " " })).toBe(false);
    expect(isFiltering({ ...NO_FILTER, subject: "work" })).toBe(true);
  });

  it("u retku nema identifikatora, uređaja ni zahtjeva, i nema zbroja po osobi", () => {
    const row = rowsOf([entry(5, { actorId: "00000000-0000-4000-8000-0000000000aa", deviceLabel: "Uređaj", requestId: "00000000-0000-4000-8000-0000000000bb" })])[0]!;
    expect(JSON.stringify(row)).not.toMatch(/0000000000aa|Uređaj|0000000000bb/);
    expect(Object.keys(row).sort()).toEqual(["action", "actionKey", "actor", "at", "id", "person", "subject", "subjectKey"]);
  });
});

describe("razdoblje", () => {
  const now = new Date(2026, 11, 13, 12, 0, 0);
  it("zadano je zadnjih sedam dana uključujući danas", () => {
    expect(defaultDays(now)).toEqual({ from: "2026-12-07", to: "2026-12-13" });
  });
  it("cijeli dani, a kraj ne ide iza sada", () => {
    const p = periodOf("2026-12-01", "2026-12-05", now)!;
    expect(p.from).toEqual(new Date(2026, 11, 1, 0, 0, 0, 0));
    expect(p.to).toEqual(new Date(2026, 11, 5, 23, 59, 59, 999));
    expect(periodOf("2026-12-13", "2026-12-13", now)!.to).toEqual(now);
  });
  it("loš ili obrnut ulaz je null", () => {
    for (const [a = "", b = ""] of [["", "2026-12-05"], ["2026-12-05", "2026-12-01"], ["2026-02-30", "2026-03-01"], ["2026-13-01", "2026-12-01"], ["x", "y"]]) {
      expect(periodOf(a, b, now)).toBeNull();
    }
  });
});
