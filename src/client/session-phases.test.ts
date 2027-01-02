import { describe, expect, it } from "vitest";
import { nextPhase, PHASES, phaseIn, trailsIn, type NoteRow } from "./session-notes";
import { phaseMinutes, phaseRanges } from "./session-phases";

const part = { firstIndex: 0, lastIndex: 3 };
const sessions = [part];
const first = { firstIndex: 0, lastIndex: 1, activeMinutes: 0 };
const last = { firstIndex: 2, lastIndex: 3, activeMinutes: 8 };
const activity = { sessions: [{ ...part, parts: [first, last], activeMinutes: 8 }], total: 8 };
const row = (id: string, index: number, text: string, supersedes: string | null = null): NoteRow =>
  ({ id, eventId: `session-phase/${index}`, text, supersedes, at: "2026-10-14T09:00:00Z" });

describe("manual session phases", () => {
  it("writes exactly the four human-readable choices and never starts with one", () => {
    expect(PHASES.map(p => nextPhase([], part, p).text)).toEqual(["Nacrt", "Razrada", "Revizija", "Završna"]);
    expect(phaseRanges(sessions, [])[0]!.phase).toBe("none");
    expect(phaseMinutes(phaseRanges(sessions, []), 0)).toBeNull();
    for (const firstIndex of [-1, 4, 1.5, NaN]) expect(() => nextPhase([], { ...part, firstIndex }, "draft")).toThrow();
  });

  it.each(["Plan", "Pisanje", "Dorada", "Lektura"])("retains %s without guessing its meaning", text => {
    const rows = [row("a", 3, text)];
    expect(phaseRanges(sessions, rows, activity).map(r => r.phase)).toEqual(["none", "unknown"]);
    expect(phaseIn(rows, part)).toBeNull();
    expect(nextPhase(rows, last, "revision")).toEqual({ eventId: "session-phase/3", text: "Revizija", supersedes: "a" });
    expect(nextPhase(rows, last, null).text).toBe("Bez oznake");
  });

  it("selects only the confirmed subrange, keeps zero and rejects a different head's bounds", () => {
    const rows = [row("a", 1, "Nacrt"), row("b", 2, "Završna"), row("c", 4, "Revizija")];
    const parts = phaseRanges(sessions, rows, activity);
    expect(parts.map(r => [r.phase, r.activeMinutes])).toEqual([["draft", 0], ["final", 8]]);
    expect(phaseMinutes(parts, 8)).toEqual({ draft: 0, development: 0, revision: 0, final: 8, none: 0, unknown: 0 });
    expect(phaseMinutes(parts, 9)).toBeNull();
    expect(phaseMinutes(phaseRanges([first], rows, activity), 0)).toBeNull();
    expect(phaseRanges([last, first], rows, activity)).toEqual([]);
    expect(phaseMinutes(phaseRanges([first], rows, { sessions: [first], total: 0 }), 0)?.draft).toBe(0);
  });

  it("does not choose the latest of two anchors in a merged range, or overwrite either", () => {
    const rows = [row("a", 0, "Nacrt"), row("b", 2, "Razrada")];
    expect(phaseIn(rows, part)).toBeNull();
    expect(phaseRanges(sessions, rows)[0]!.phase).toBe("unknown");
    expect(() => nextPhase(rows, part, "final")).toThrow();
    expect(nextPhase(rows, last, null)).toEqual({ eventId: "session-phase/2", text: "Bez oznake", supersedes: "b" });
    expect(phaseRanges(sessions, [...rows, row("c", 2, "Bez oznake", "b")])[0]!.phase).toBe("draft");
  });

  it("does not count missing, circular, forked or cross-segment corrections as verified", () => {
    for (const rows of [[row("a", 0, "Nacrt", "lost")], [row("a", 0, "Nacrt", "a")],
      [row("a", 0, "Nacrt"), row("b", 0, "Završna", "a"), row("c", 0, "Revizija", "a")],
      [row("a", 0, "Nacrt"), row("b", 1, "Završna", "a")]]) {
      expect(phaseRanges(sessions, rows)[0]).toMatchObject({ valid: false, phase: "unknown" });
    }
    const rows = [row("a", 0, "Nacrt"), row("b", 2, "Završna", "a")];
    expect(trailsIn(rows, "phase", first)[0]!.head.text).toBe("Nacrt");
    expect(trailsIn(rows, "phase", last)[0]!.earlier).toEqual([]);
  });
});
