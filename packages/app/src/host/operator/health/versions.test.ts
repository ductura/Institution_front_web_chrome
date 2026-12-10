import { describe, expect, it } from "vitest";

import { versionWarnings, parseVersion, WEB_VERSION } from "./versions";
import { healthRows } from "./view";

const ok = { status: "ok", apiVersion: "1.154.0", serverVersion: "1.154.0", minClientVersion: "0.1.0" } as const;

describe("inačice poslužitelja i aplikacije", () => {
  it("očekivani par nema upozorenja", () => {
    expect(versionWarnings(ok)).toEqual([]);
  });
  it("aplikacija starija od najstarije podržane upozorava", () => {
    expect(versionWarnings({ ...ok, minClientVersion: "0.2.0" })).toEqual(["clientTooOld"]);
    expect(versionWarnings({ ...ok, minClientVersion: "0.10.0" }, "0.9.0")).toEqual(["clientTooOld"]);
  });
  it("druga glavna inačica sučelja upozorava", () => {
    expect(versionWarnings({ ...ok, apiVersion: "2.0.0" })).toEqual(["apiMajorDiffers"]);
  });
  it("neispravna ili nejavljena inačica se ne uspoređuje, ali se to kaže", () => {
    expect(versionWarnings({ status: "ok" })).toEqual(["cannotCompare"]);
    expect(versionWarnings({ ...ok, minClientVersion: "abc" })).toEqual(["cannotCompare"]);
    expect(parseVersion("1.2")).toBeNull();
  });
  it("redak aplikacije je u tablici", () => {
    const rows = healthRows({ health: ok, ready: null, notReady: null });
    expect(rows.find((r) => r.id === "webVersion")?.value).toBe(WEB_VERSION);
  });
});
