import { describe, expect, it } from "vitest";

import { GUTTER, MAX_GUTTERS, trackLayout } from "./track-model";

const at = (day: number, hour: number, minute = 0) => new Date(Date.UTC(2026, 11, day, hour, minute)).toISOString();

describe("trackLayout", () => {
  it("draws nothing without sessions", () => {
    expect(trackLayout({ sessions: [], pastes: [], gaps: [] })).toEqual({ sessions: [], pastes: [], gaps: [], kinds: [] });
  });

  it("puts a declared gap at the known minute without inventing a start", () => {
    const nextStartedAt = at(1, 10, 30);
    const track = trackLayout({ sessions: [{ from: at(1, 10), to: at(1, 11) }], pastes: [], gaps: [{ nextStartedAt }] });
    expect(track.gaps).toEqual([{ left: 50, kind: "declared" }]);
    expect(track.kinds).toEqual(["session", "declared"]);
  });

  it("fills the track with the sessions and folds the days between them into a gutter", () => {
    const track = trackLayout({ sessions: [{ from: at(1, 10), to: at(1, 11) }, { from: at(5, 10), to: at(5, 11) }], pastes: [], gaps: [] });
    const [first, second] = track.sessions;
    expect(first).toMatchObject({ number: 1, left: 0, width: 49, minutes: 60 });
    expect(second).toMatchObject({ number: 2, left: 49 + GUTTER, width: 49 });
    expect(second!.left + second!.width).toBe(100);
  });

  it("keeps a short session visible beside a long one", () => {
    const track = trackLayout({ sessions: [{ from: at(1, 8), to: at(1, 18) }, { from: at(2, 8), to: at(2, 8, 1) }], pastes: [], gaps: [] });
    expect(track.sessions[1]!.width).toBeGreaterThan(5);
  });

  it("sorts the sessions by time and numbers them in that order", () => {
    const track = trackLayout({ sessions: [{ from: at(3, 9), to: at(3, 10) }, { from: at(1, 9), to: at(1, 10) }], pastes: [], gaps: [] });
    expect(track.sessions.map((s) => s.from)).toEqual([at(1, 9), at(3, 9)]);
    expect(track.sessions.map((s) => s.number)).toEqual([1, 2]);
  });

  it("puts a paste where it happened inside its session", () => {
    const track = trackLayout({
      sessions: [{ from: at(1, 10), to: at(1, 12) }],
      pastes: [{ at: { from: at(1, 11), to: at(1, 11) }, characters: 400 }],
      gaps: [],
    });
    expect(track.pastes).toEqual([{ left: 50, at: { from: at(1, 11), to: at(1, 11) }, characters: 400 }]);
  });

  it("puts a gap in the record inside the gutter after the session it follows", () => {
    const track = trackLayout({
      sessions: [{ from: at(1, 10), to: at(1, 11) }, { from: at(2, 10), to: at(2, 11) }],
      pastes: [],
      gaps: [{ previousEndedAt: at(1, 11), nextStartedAt: at(2, 10) }],
    });
    expect(track.gaps[0]!.left).toBe(49);
  });

  it("names in the legend only the kinds on the track", () => {
    const sessions = [{ from: at(1, 10), to: at(1, 11) }];
    expect(trackLayout({ sessions, pastes: [], gaps: [] }).kinds).toEqual(["session"]);
    expect(trackLayout({ sessions, pastes: [{ at: { from: at(1, 10, 30), to: at(1, 10, 30) }, characters: 300 }], gaps: [] }).kinds)
      .toEqual(["session", "paste"]);
  });

  it("keeps every session on the track with a real width when there are more than fifty", () => {
    const sessions = Array.from({ length: 60 }, (_, i) => ({ from: at(1 + Math.floor(i / 10), 8 + (i % 10)), to: at(1 + Math.floor(i / 10), 8 + (i % 10), 30) }));
    const track = trackLayout({ sessions, pastes: [{ at: { from: sessions[59]!.from, to: sessions[59]!.from }, characters: 300 }], gaps: [] });
    expect(track.sessions).toHaveLength(60);
    for (const s of track.sessions) expect(s.width).toBeGreaterThan(0);
    const last = track.sessions[59]!;
    expect(last.left + last.width).toBeCloseTo(100, 1);
    const gutters = track.sessions.slice(1).reduce((sum, s, i) => sum + s.left - track.sessions[i]!.left - track.sessions[i]!.width, 0);
    expect(gutters).toBeLessThanOrEqual(MAX_GUTTERS + 0.5);
    expect(track.pastes[0]!.left).toBeGreaterThanOrEqual(last.left);
    expect(track.pastes[0]!.left).toBeLessThanOrEqual(100);
  });
});
