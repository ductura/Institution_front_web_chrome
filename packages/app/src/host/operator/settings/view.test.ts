import { describe, expect, it } from "vitest";

import { settingName, UNNAMED } from "../../setting-names";
import { CATALOGUE, NETWORK, OWN } from "./fixtures";
import type { Catalogue, LevelRead, LevelValues, SettingsData, SettingsState } from "./read";
import { grouped, isHeld, parseInteger, readAgain, rowsOf, shownRows, withSaved } from "./view";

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
    expect(idle).toMatchObject({ key: "network.session_idle_minutes", value: 60, source: "own", bound: { min: 30, max: 90 }, min: 30, max: 90, locked: false });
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

  it("holds back the e-mail notifications (P-17) and the keys nothing reads yet, and keeps the rest", () => {
    const held = /^(notifications\.(email|push|quiet)(\.|$)|(display|a11y|editor|sound|privacy|operator)\.|messages\.(notify|read_receipts|enter_sends)$|view\.page_size$)/;
    const all = rowsOf(catalogue, "personal", OWN() as LevelValues);
    const shown = shownRows(all).map((row) => row.key);
    for (const prefix of ["notifications.email.", "notifications.push.", "notifications.quiet.", "display.", "a11y.", "editor.", "sound.", "privacy.", "operator.", "messages.notify", "messages.read_receipts", "messages.enter_sends", "view.page_size", "teacher."]) {
      expect(all.some((row) => row.key.startsWith(prefix)), prefix).toBe(true);
    }
    expect(shown.filter((key) => held.test(key))).toEqual([]);
    expect(shown).toEqual(expect.arrayContaining(["notifications.reminder_offsets", "notifications.digest", "notifications.digest_hour", "messages.allow_from", "locale.time_zone"]));
    // A teacher's own keys stand in the profile's settings; every other key that is not held stays.
    expect(shown.filter((key) => key.startsWith("teacher."))).toEqual([]);
    expect(shown).toHaveLength(all.filter((row) => !held.test(row.key) && !row.key.startsWith("teacher.")).length);
    // The request limits are applied by the server but stay hidden by decision, so the idle limit is the one network key shown.
    const network = rowsOf(catalogue, "network_security", NETWORK() as LevelValues);
    expect(network.length).toBeGreaterThan(1);
    expect(shownRows(network).map((row) => row.key)).toEqual(["network.session_idle_minutes"]);
  });

  it("holds the page size and the two teacher's keys nothing reads, and no other key of those groups", () => {
    const keys = rowsOf(catalogue, "personal", OWN() as LevelValues).map((row) => row.key).filter((key) => /^(view|teacher)\./.test(key));
    expect(keys.filter(isHeld).sort()).toEqual(["teacher.review_start", "teacher.submission_notify", "view.page_size"]);
    expect(keys.filter((key) => !isHeld(key))).toEqual(expect.arrayContaining(["teacher.default_deadline_days", "view.start_page"]));
    // The operator's own level has no row in this read; its keys are held by their prefix.
    for (const key of ["operator.alert_levels", "operator.refresh_seconds", "operator.default_view"]) expect([key, isHeld(key)]).toEqual([key, true]);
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

describe("MI-POSTAVKE: the page after a save", () => {
  const KEY = "network.session_idle_minutes";
  const network = (): LevelRead => ({ kind: "ready", data: NETWORK() as LevelValues });
  const idle = (level: LevelRead) => (level.kind === "ready" ? rowsOf(catalogue, "network_security", level.data).find((row) => row.key === KEY) : undefined);
  const data = (over: Partial<SettingsData> = {}): SettingsData => ({ catalogue, own: { kind: "ready", data: OWN() as LevelValues }, institution: null, network: network(), networkWrite: "yes", ...over });
  const ready = (over: Partial<SettingsData> = {}) => ({ kind: "ready", data: data(over) }) satisfies SettingsState;

  it("shows the saved value as the level's own, and nothing of its own once the row is removed", () => {
    expect(idle(withSaved(network(), KEY, 45, { min: 30, max: 90 }))).toMatchObject({ value: 45, source: "own", bound: { min: 30, max: 90 } });
    expect(idle(withSaved(network(), KEY, null, null))?.source).not.toBe("own");
    expect(withSaved({ kind: "denied" }, KEY, 45, null)).toEqual({ kind: "denied" });
  });

  it("keeps what was shown when it cannot be read again, and lets a refusal replace it", () => {
    const before = ready({ network: withSaved(network(), KEY, 45, null) });
    expect(readAgain(before, { kind: "unavailable" })).toBe(before);
    const partly = readAgain(before, ready({ network: { kind: "unavailable" }, networkWrite: "unknown" }));
    expect(partly).toMatchObject({ kind: "ready", data: { network: before.data.network, networkWrite: "yes" } });
    expect(readAgain(before, ready({ network: { kind: "denied" }, networkWrite: "no" }))).toMatchObject({ data: { network: { kind: "denied" }, networkWrite: "no" } });
    expect(readAgain({ kind: "loading" }, { kind: "unavailable" })).toEqual({ kind: "unavailable" });
  });
});
