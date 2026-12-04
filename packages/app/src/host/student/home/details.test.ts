// Daniel 4. 12. (9): the card's instructions, read once per assignment and only when opened.
import { afterEach, describe, expect, it, vi } from "vitest";

import { detailsOf, detailsOnce, forgetDetails, wordsLine } from "./details";

afterEach(() => forgetDetails());

describe("wordsLine", () => {
  it("names the range, a floor, a ceiling or nothing", () => {
    expect(wordsLine(1500, 2000)).toBe("Opseg: 1500 do 2000 riječi");
    expect(wordsLine(800, null)).toBe("Opseg: najmanje 800 riječi");
    expect(wordsLine(null, 1200)).toBe("Opseg: najviše 1200 riječi");
    expect(wordsLine(null, null)).toBeNull();
  });
});

describe("detailsOf", () => {
  it("waits, falls back, or gives the trimmed instructions", () => {
    expect(detailsOf(null)).toEqual({ kind: "loading" });
    expect(detailsOf({ kind: "unavailable" } as never)).toEqual({ kind: "unavailable" });
    const read = { kind: "available", view: { instructions: "  Opišite obilazak.  ", wordMin: null, wordMax: 900 } } as never;
    expect(detailsOf(read)).toEqual({ kind: "ready", instructions: "Opišite obilazak.", words: "Opseg: najviše 900 riječi" });
    const blank = { kind: "available", view: { instructions: "   ", wordMin: null, wordMax: null } } as never;
    expect(detailsOf(blank)).toEqual({ kind: "ready", instructions: null, words: null });
  });
});

describe("detailsOnce", () => {
  it("reads an assignment once and keeps the answer", async () => {
    const read = vi.fn(async () => ({ kind: "available", view: { instructions: "x", wordMin: null, wordMax: null } }) as never);
    await detailsOnce("a1", read);
    await detailsOnce("a1", read);
    expect(read).toHaveBeenCalledTimes(1);
  });

  it("asks again after a failed read", async () => {
    const read = vi.fn(async () => ({ kind: "unavailable" }) as never);
    await detailsOnce("a2", read);
    await detailsOnce("a2", read);
    expect(read).toHaveBeenCalledTimes(2);
  });
});
