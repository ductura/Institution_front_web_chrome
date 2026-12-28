// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";

import { keepStorage } from "./durable-storage";

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2027, 0, 10);
const browser = (kept: boolean, answer: boolean) => ({ persisted: vi.fn(async () => kept), persist: vi.fn(async () => answer) });

describe("ED-POB-09: the browser is asked to keep the text for good", () => {
  beforeEach(() => localStorage.clear());

  it("asks, and says what the browser answered", async () => {
    expect(await keepStorage(browser(false, true), NOW)).toBe(true);
    localStorage.clear();
    expect(await keepStorage(browser(false, false), NOW)).toBe(false);
  });

  it("asks nothing where the storage is already kept", async () => {
    const storage = browser(true, false);
    expect(await keepStorage(storage, NOW)).toBe(true);
    expect(storage.persist).not.toHaveBeenCalled();
    expect(localStorage.length).toBe(0);
  });

  it("asks again only after a week, or when the clock was set back", async () => {
    const storage = browser(false, false);
    await keepStorage(storage, NOW);
    await keepStorage(storage, NOW + 6 * DAY);
    expect(storage.persist).toHaveBeenCalledTimes(1);
    await keepStorage(storage, NOW + 7 * DAY);
    expect(storage.persist).toHaveBeenCalledTimes(2);
    await keepStorage(storage, NOW);
    expect(storage.persist).toHaveBeenCalledTimes(3);
  });

  it("handles denied access even before a storage method can be called", async () => {
    const blocked = {
      get storage(): never { throw new DOMException("Access denied", "SecurityError"); },
    };
    vi.stubGlobal("navigator", blocked);
    try {
      await expect(keepStorage()).resolves.toBe(false);
      expect(localStorage.length).toBe(0);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("never throws: no such browser part, a refusal, or a storage that keeps no mark", async () => {
    expect(await keepStorage(null, NOW)).toBe(false);
    expect(await keepStorage({}, NOW)).toBe(false);
    expect(await keepStorage({ persisted: async () => { throw new Error("SecurityError"); }, persist: async () => true }, NOW)).toBe(false);
    const storage = browser(false, true);
    const full = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("QuotaExceededError"); });
    try {
      expect(await keepStorage(storage, NOW)).toBe(false);
      expect(storage.persist).not.toHaveBeenCalled();
    } finally { full.mockRestore(); }
  });
});
