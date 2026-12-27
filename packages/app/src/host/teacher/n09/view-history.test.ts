import { describe, expect, it } from "vitest";
import { previousView, seeView, viewTrail, type View } from "./view-history";

const view = (n: number, over: Partial<View> = {}): View => ({ n, scoped: null, portion: null, filter: new Set(), only: null, ...over });
const steps = [0, 1, 2, 5, 9, 14];

describe("view history", () => {
  it("returns to the view left by a jump and by a filter, and not to single steps", () => {
    let trail = viewTrail(view(14));
    trail = seeView(trail, view(2), steps, false, 1000);
    trail = seeView(trail, view(5), steps, false, 3000);
    trail = seeView(trail, view(5, { filter: new Set(["paste"]) }), steps, false, 5000);
    expect(trail.past.map((v) => v.n)).toEqual([14, 5]);
    const back = previousView(trail)!;
    expect([back.view.n, back.view.filter.size]).toEqual([5, 0]);
    expect(previousView(back.trail)!.view.n).toBe(14);
    expect(previousView(previousView(back.trail)!.trail)).toBeNull();
  });

  it("keeps only the origin of a drag, and nothing playback passes", () => {
    let trail = viewTrail(view(14));
    trail = seeView(trail, view(5), steps, false, 1000);
    trail = seeView(trail, view(1), steps, false, 1300);
    trail = seeView(trail, view(9), steps, true, 9000);
    expect(trail.past.map((v) => v.n)).toEqual([14]);
    expect(trail.current.n).toBe(9);
  });

  it("keeps at most fifty views", () => {
    let trail = viewTrail(view(0));
    for (let i = 1; i <= 60; i++) trail = seeView(trail, view(i * 3), [], false, i * 1000);
    expect(trail.past).toHaveLength(50);
  });
});
