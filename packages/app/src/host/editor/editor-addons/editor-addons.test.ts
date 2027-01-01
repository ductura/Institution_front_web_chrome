// @vitest-environment jsdom
// "Dodaci editora": defaults come from the assignment's tools, formulas are on for every work, code is free, the choice is local.
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  addonDefault, addonOn, addonReason, addonsStorageKey, keepAddonChoice, readAddonChoices, resetAddonsForTest,
} from "./editor-addons";

afterEach(() => { vi.restoreAllMocks(); localStorage.clear(); resetAddonsForTest(); });

describe("editor add-ons model", () => {
  it("is on by default for formulas, and for code exactly when the tools offer it", () => {
    expect(addonDefault("formula", ["formula", "code"])).toBe(true);
    expect(addonDefault("code", ["formula"])).toBe(false);
    expect(addonOn("code", ["code"], {})).toBe(true);
    expect(addonReason("formula", ["formula"], {})).toBe("profileOn");
    expect(addonReason("code", [], {})).toBe("profileOff");
  });

  it("has formulas on where the assignment names no tools, and keeps the student's choice over that", () => {
    expect(addonOn("formula", [], {})).toBe(true);
    expect(addonReason("formula", [], {})).toBe("standard");
    expect(addonOn("formula", ["code"], { formula: false })).toBe(false);
    expect(addonReason("formula", [], { formula: true })).toBe("choice");
  });

  it("lets the student switch formulas off and back on, and code freely", () => {
    expect(addonOn("formula", ["formula"], { formula: false })).toBe(false);
    expect(addonOn("formula", ["formula"], { formula: true })).toBe(true);
    expect(addonOn("code", [], { code: true })).toBe(true);
    expect(addonOn("code", ["code"], { code: false })).toBe(false);
    expect(addonReason("code", [], { code: true })).toBe("choice");
  });

  it("keeps only explicit choices per work, in this browser", () => {
    expect(readAddonChoices("w1")).toEqual({});
    keepAddonChoice("w1", "code", true);
    keepAddonChoice("w1", "formula", false);
    expect(readAddonChoices("w1")).toEqual({ code: true, formula: false });
    expect(readAddonChoices("w2")).toEqual({});
    expect(localStorage.getItem(addonsStorageKey("w1"))).toBe('{"code":true,"formula":false}');
  });

  it("ignores damaged storage", () => {
    localStorage.setItem(addonsStorageKey("w"), "{nope");
    expect(readAddonChoices("w")).toEqual({});
    localStorage.setItem(addonsStorageKey("w"), '{"code":"yes","formula":false}');
    expect(readAddonChoices("w")).toEqual({ formula: false });
  });

  it("keeps the choice for this visit when the storage fails", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("full"); });
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("blocked"); });
    expect(keepAddonChoice("w", "code", true)).toEqual({ code: true });
    expect(readAddonChoices("w")).toEqual({ code: true });
  });
});
