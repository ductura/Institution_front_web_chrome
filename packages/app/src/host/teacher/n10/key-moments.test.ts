import { describe, expect, it } from "vitest";

import { FAKE_DETAILS, FAKE_SUMMARY } from "./fake-port";
import { KEY_MOMENTS, keyMomentsOf } from "./key-moments";

describe("3-R10: the five key moments", () => {
  it("takes at most five, ordered by time", () => {
    const moments = keyMomentsOf(FAKE_SUMMARY, FAKE_DETAILS);
    expect(moments.length).toBeLessThanOrEqual(KEY_MOMENTS);
    const times = moments.map((m) => Date.parse(m.at));
    expect(times).toEqual([...times].sort((a, b) => a - b));
  });

  it("states only what the record states: every moment is a time the summary or the details already hold", () => {
    const known = JSON.stringify([FAKE_SUMMARY, FAKE_DETAILS]);
    for (const moment of keyMomentsOf(FAKE_SUMMARY, FAKE_DETAILS)) expect(known).toContain(moment.at);
  });

  it("keeps the largest paste and invents nothing when the details are not readable", () => {
    const largest = Math.max(...FAKE_SUMMARY.pastes.listed.map((p) => p.characters));
    const moments = keyMomentsOf(FAKE_SUMMARY, null);
    expect(moments.some((m) => m.kind === "paste" && m.characters === largest)).toBe(true);
    expect(moments.some((m) => m.kind === "import" || m.kind === "assistant")).toBe(false);
  });

  it("gives the same moments for the same record", () => {
    expect(keyMomentsOf(FAKE_SUMMARY, FAKE_DETAILS)).toEqual(keyMomentsOf(FAKE_SUMMARY, FAKE_DETAILS));
  });
});
