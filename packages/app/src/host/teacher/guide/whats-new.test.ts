import { describe, expect, it } from "vitest";

import { findForbiddenTerms } from "../../../../../../scripts/forbidden-terms/terms.ts";
import { teacherGuideHr } from "./messages.hr";
import { entryAnchor, isIsoDate, loadSeenDate, newestDate, parseSeenDate, saveSeenDate, WHATS_NEW_KEY, whatsNewSince, type NewEntry } from "./whats-new";
import { teacherWhatsNewHr } from "./whats-new.hr";

const e = (since: string, text = since): NewEntry => ({ since, groupId: "zadatak", sectionId: "novi-zadatak", text });
const store = (initial?: string) => {
  const data = new Map<string, string>(initial === undefined ? [] : [[WHATS_NEW_KEY, initial]]);
  return { data, getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
};

describe("NTE-UPU-1: „Što je novo” in the teacher's guide", () => {
  it("shows every entry on the first visit, newest first", () => {
    const list = [e("2026-12-01"), e("2026-12-19", "b"), e("2026-12-19", "a")];
    expect(whatsNewSince(list, null).map((x) => x.text)).toEqual(["b", "a", "2026-12-01"]);
  });

  it("shows only what is newer than the seen date, and nothing once it is seen", () => {
    const list = [e("2026-12-01"), e("2026-12-19")];
    expect(whatsNewSince(list, "2026-12-01").map((x) => x.since)).toEqual(["2026-12-19"]);
    expect(whatsNewSince(list, "2026-12-19")).toEqual([]);
    expect(whatsNewSince([], null)).toEqual([]);
  });

  it("keeps the newest date and reads it back; a broken store counts as a first visit", () => {
    const s = store();
    expect(newestDate([e("2026-12-01"), e("2026-12-19")])).toBe("2026-12-19");
    expect(saveSeenDate(s, [e("2026-12-01"), e("2026-12-19")])).toBe(true);
    expect(loadSeenDate(s)).toBe("2026-12-19");
    expect(loadSeenDate(store("not a date"))).toBeNull();
    expect(loadSeenDate(store("2026-02-31"))).toBeNull();
    expect(loadSeenDate({ getItem: () => { throw new Error("blocked"); }, setItem: () => {} })).toBeNull();
    expect(saveSeenDate({ getItem: () => null, setItem: () => { throw new Error("full"); } }, [e("2026-12-19")])).toBe(false);
    expect(saveSeenDate(null, [e("2026-12-19")])).toBe(false);
    expect(saveSeenDate(s, [])).toBe(false);
    expect(parseSeenDate(undefined)).toBeNull();
    expect(isIsoDate("2026-12-19")).toBe(true);
  });

  it("has no link to a section the guide does not have", () => {
    expect(entryAnchor(teacherGuideHr, e("2026-12-19"))).toBe("zadatak-novi-zadatak");
    expect(entryAnchor(teacherGuideHr, { ...e("2026-12-19"), sectionId: "nema" })).toBeNull();
  });

  it("the shipped list points to real sections, has valid dates and no forbidden terms", () => {
    expect(teacherWhatsNewHr.length).toBeGreaterThan(0);
    for (const entry of teacherWhatsNewHr) {
      expect(isIsoDate(entry.since), entry.text).toBe(true);
      expect(entryAnchor(teacherGuideHr, entry), entry.text).not.toBeNull();
      expect(findForbiddenTerms(entry.text), entry.text).toEqual([]);
    }
  });
});
