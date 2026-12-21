import { describe, expect, it } from "vitest";

import { settingName, UNNAMED } from "../../setting-names";
import { CATALOGUE, NETWORK, OWN } from "./fixtures";
import type { Catalogue, LevelValues } from "./read";
import { grouped, parseInteger, rowsOf, shownRows } from "./view";

const catalogue = CATALOGUE() as Catalogue;

describe("MI-POSTAVKE: rows of a level", () => {
  it("offers only the keys the catalogue allows at that level", () => {
    const network = rowsOf(catalogue, "network_security", NETWORK() as LevelValues);
    expect(network.length).toBeGreaterThan(0);
    expect(network.every((row) => row.key.startsWith("network."))).toBe(true);
    const personal = rowsOf(catalogue, "personal", OWN() as LevelValues).map((row) => row.key);
    expect(personal).toEqual(catalogue.keys.filter((definition) => (definition.levels as readonly string[]).includes("personal")).map((definition) => definition.key));
    expect(personal).toEqual(expect.arrayContaining(["notifications.email", "display.reduced_motion"]));
    expect(personal.some((key) => key.startsWith("network."))).toBe(false);
  });

  it("shows the level's own value with its bound, else the inherited value and its source", () => {
    const [idle] = rowsOf(catalogue, "network_security", NETWORK() as LevelValues);
    expect(idle).toMatchObject({ key: "network.session_idle_minutes", value: 60, source: "own", bound: { min: 30, max: 90 }, min: 15, max: 120, locked: false });
    const motion = rowsOf(catalogue, "personal", OWN() as LevelValues).find((row) => row.key === "display.reduced_motion");
    expect(motion).toMatchObject({ value: false, source: "default", bound: null });
  });

  it("falls back to the catalogue default when the server sends nothing for a key", () => {
    const empty: LevelValues = { level: "network_security", course: null, values: [], inherited: [] };
    const idle = rowsOf(catalogue, "network_security", empty)[0];
    expect(idle).toMatchObject({ value: 30, source: "default" });
  });

  it("narrows the limits to a higher level's bound and offers no change under a lock", () => {
    const values: LevelValues = { level: "network_security", course: null, values: [], inherited: [
      { key: "network.session_idle_minutes", value: 45, source: "system", bound: { min: 20, max: 60 } },
      { key: "network.rate_limit_login_per_ip", value: 30, source: "system", bound: { locked: true } },
    ] };
    const rows = rowsOf(catalogue, "network_security", values);
    expect(rows.find((row) => row.key === "network.session_idle_minutes")).toMatchObject({ value: 45, source: "system", min: 20, max: 60, locked: false });
    expect(rows.find((row) => row.key === "network.rate_limit_login_per_ip")).toMatchObject({ locked: true });
  });

  it("holds back the e-mail notifications (P-17) and keeps the rest", () => {
    const all = rowsOf(catalogue, "personal", OWN() as LevelValues);
    const shown = shownRows(all).map((row) => row.key);
    expect(all.some((row) => row.key.startsWith("notifications.email."))).toBe(true);
    expect(shown.some((key) => key === "notifications.email" || key.startsWith("notifications.email."))).toBe(false);
    expect(shown).toContain("display.reduced_motion");
    expect(shown).toHaveLength(all.filter((row) => row.key !== "notifications.email" && !row.key.startsWith("notifications.email.")).length);
  });

  it("names every network key of the catalogue in Croatian, never as the raw key", () => {
    for (const row of rowsOf(catalogue, "network_security", NETWORK() as LevelValues)) expect([row.key, UNNAMED.key]).not.toContain(settingName(row.key));
    expect(settingName("network.unknown_key")).toBe(UNNAMED.key);
    expect(settingName("constructor")).toBe(UNNAMED.key);
  });

  it("groups the rows as the catalogue does and loses none of them", () => {
    const rows = shownRows(rowsOf(catalogue, "personal", OWN() as LevelValues));
    const groups = grouped(rows);
    expect(new Set(groups.map(({ group }) => group)).size).toBe(groups.length);
    for (const { group, rows: members } of groups) expect(members.every((row) => row.group === group)).toBe(true);
    expect(groups.flatMap((g) => g.rows.map((row) => row.key)).sort()).toEqual(rows.map((row) => row.key).sort());
  });
});

describe("MI-POSTAVKE: a typed whole number", () => {
  const row = { min: 15, max: 120 };
  it("takes a whole number within the limits", () => {
    expect(parseInteger(row, " 60 ")).toEqual({ ok: true, value: 60 });
    expect(parseInteger(row, "15")).toEqual({ ok: true, value: 15 });
    expect(parseInteger(row, "120")).toEqual({ ok: true, value: 120 });
  });
  it("refuses anything else before the server is asked", () => {
    for (const text of ["", "abc", "6.5", "1e2", "0x10", "60min", "9999999999"]) expect(parseInteger(row, text), text).toEqual({ ok: false, reason: "not_integer" });
    for (const text of ["14", "121", "-1"]) expect(parseInteger(row, text), text).toEqual({ ok: false, reason: "out_of_range" });
  });
});
