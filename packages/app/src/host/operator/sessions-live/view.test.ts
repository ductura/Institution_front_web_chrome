import { describe, expect, it, vi } from "vitest";

import { answer, INSTITUTION_A, INSTITUTION_B, session } from "./fixtures";
import { liveSessionsMessages as t } from "./messages.hr";
import { readLiveSessions, scopeOf, withinScope } from "./read";
import { ALL, announcement, effectiveFilter, institutionChoice, noMatchText, roleCounts, visibleSessions } from "./view";

const baseUrl = "https://ductura.example.invalid";
const mixed = [session(1, "student"), session(2, "student", INSTITUTION_B), session(3, "teacher"), session(4, "network_engineer", INSTITUTION_B)];

describe("brojke po ulozi", () => {
  it("daje svih šest uloga redom poslužitelja, s brojem cijelog opsega, a ne učitane stranice", () => {
    const data = answer([session(1, "student")], { total: 250, byRole: [
      { role: "institution_admin", sessions: 2 }, { role: "network_engineer", sessions: 1 }, { role: "mentor", sessions: 7 },
      { role: "teacher", sessions: 40 }, { role: "student", sessions: 200 }, { role: "none", sessions: 0 },
    ] });
    expect(roleCounts(data).map((c) => [c.role, c.sessions])).toEqual([
      ["institution_admin", 2], ["network_engineer", 1], ["mentor", 7], ["teacher", 40], ["student", 200], ["none", 0],
    ]);
    expect(roleCounts(data).reduce((sum, c) => sum + c.sessions, 0)).toBe(data.total);
    expect(roleCounts(data)[0]!.label).toBe(t.roles.institution_admin);
  });

  it("uloga koje nema u odgovoru broji se kao 0", () => {
    const data = answer([], { byRole: [{ role: "student", sessions: 3 }] });
    expect(roleCounts(data).map((c) => c.sessions)).toEqual([0, 0, 0, 0, 3, 0]);
  });
});

describe("filtar", () => {
  it("sužava učitane sesije po ulozi i po ustanovi", () => {
    expect(visibleSessions(mixed, { role: ALL, institution: ALL })).toHaveLength(4);
    expect(visibleSessions(mixed, { role: "student", institution: ALL }).map((s) => s.sessionId)).toEqual([mixed[0]!.sessionId, mixed[1]!.sessionId]);
    expect(visibleSessions(mixed, { role: ALL, institution: INSTITUTION_B })).toEqual([mixed[1], mixed[3]]);
    expect(visibleSessions(mixed, { role: "teacher", institution: INSTITUTION_B })).toEqual([]);
  });

  it("operater bira među ustanovama sa sesijom uživo; nepoznata ustanova vraća na sve", () => {
    const choice = institutionChoice("all", answer(mixed), INSTITUTION_B);
    expect(choice.locked).toBe(false);
    expect(choice.value).toBe(INSTITUTION_B);
    expect(choice.options.map((o) => o.value)).toEqual([ALL, INSTITUTION_A, INSTITUTION_B]);
    expect(institutionChoice("all", answer(mixed), "00000000-0000-4000-8000-0000000000ff").value).toBe(ALL);
  });

  it("administratoru ustanove filtar ustanove je zaključan na vlastitu ustanovu, što god se traži", () => {
    const data = answer([session(1, "student"), session(2, "teacher")]);
    const choice = institutionChoice("institution", data, INSTITUTION_B);
    expect(choice).toEqual({ locked: true, value: ALL, options: [{ value: ALL, label: t.ownInstitution }] });
    expect(effectiveFilter("institution", { role: "student", institution: INSTITUTION_B })).toEqual({ role: "student", institution: ALL });
    expect(effectiveFilter("all", { role: "student", institution: INSTITUTION_B })).toEqual({ role: "student", institution: INSTITUTION_B });
  });
});

describe("prazna tablica", () => {
  it("kad je popis odrezan, ne tvrdi da sesija nema, nego da mogu biti izvan učitanog dijela", () => {
    expect(noMatchText(answer(mixed))).toBe(t.noMatch);
    expect(noMatchText(answer(mixed, { next: { afterIssuedAt: "2026-12-05T08:00:00.000Z", afterSessionId: mixed[3]!.sessionId } }))).toBe(t.noMatchTruncated);
  });
});

describe("opseg i vrata", () => {
  it("administrator čita svoju ustanovu, svi ostali koje stranica pušta operaterska vrata", () => {
    expect(scopeOf("admin")).toBe("institution");
    expect(scopeOf(null)).toBe("all");
    expect(scopeOf("teacher")).toBe("all");
  });

  it("odgovor ustanove s više ustanova nije u opsegu", () => {
    expect(withinScope("institution", answer([session(1, "student")]))).toBe(true);
    expect(withinScope("institution", answer([]))).toBe(true);
    expect(withinScope("institution", answer(mixed))).toBe(false);
    expect(withinScope("all", answer(mixed))).toBe(true);
  });

  it("operater čita /ops, administrator /institution; 401 i 403 su odbijanje", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => Response.json(answer([session(1, "student")])));
    await expect(readLiveSessions("all", { baseUrl, fetchImpl })).resolves.toMatchObject({ kind: "ready" });
    await expect(readLiveSessions("institution", { baseUrl, fetchImpl })).resolves.toMatchObject({ kind: "ready" });
    const paths = fetchImpl.mock.calls.map((call) => new URL(String(call[0])).pathname);
    expect(paths).toEqual(["/api/v1/ops/sessions/live", "/api/v1/institution/sessions/live"]);
    for (const status of [401, 403]) {
      await expect(readLiveSessions("institution", { baseUrl, fetchImpl: async () => Response.json({ error: "forbidden" }, { status }) })).resolves.toEqual({ kind: "denied" });
    }
  });

  it("odbija odgovor s imenom ili e-poštom izvan ugovora i odgovor ustanove s tuđom ustanovom", async () => {
    const extra = answer([session(1, "student")]);
    const withEmail = { ...extra, sessions: [{ ...extra.sessions[0], email: "osoba@example.invalid" }] };
    await expect(readLiveSessions("all", { baseUrl, fetchImpl: async () => Response.json(withEmail) })).resolves.toEqual({ kind: "unavailable" });
    await expect(readLiveSessions("institution", { baseUrl, fetchImpl: async () => Response.json(answer(mixed)) })).resolves.toEqual({ kind: "unavailable" });
    await expect(readLiveSessions("all", { baseUrl, fetchImpl: async () => { throw new Error("offline"); } })).resolves.toEqual({ kind: "unavailable" });
  });
});

describe("aria-live", () => {
  it("javlja samo promjenu ukupnog broja, ne prvo čitanje ni isti broj", () => {
    expect(announcement(null, 5)).toBeNull();
    expect(announcement(5, 5)).toBeNull();
    expect(announcement(5, 6)).toBe("Uživo: 6");
  });
});
