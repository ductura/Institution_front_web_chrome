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

  it.each([
    { filter: new Set(["editor"]) },
    { scoped: "odlomak" },
    { only: 2 },
    { portion: { label: "Uvod", value: "uvod", steps: [2, 5], baseline: 1 } },
  ])("returns to the intermediate filter even for a quick second narrowing %j", patch => {
    const first = view(2, { filter: new Set(["paste"]) });
    const next = view(2, { ...first, ...patch });
    for (const delay of [0, 50, 799, 800]) {
      const firstTrail = seeView(viewTrail(view(2)), first, steps, false, 1000);
      const trail = seeView(firstTrail, next, steps, false, 1000 + delay);
      expect(trail.past).toEqual([view(2), first]);
      expect(previousView(trail)?.view).toEqual(first);
    }
  });

  it("keeps the narrowed view as the origin of a new drag, then coalesces its movement", () => {
    const narrowed = view(1, { only: 2 });
    let trail = seeView(viewTrail(view(1)), narrowed, steps, false, 1000);
    trail = seeView(trail, { ...narrowed, n: 9 }, steps, false, 1050);
    trail = seeView(trail, { ...narrowed, n: 5 }, [], false, 1150);
    expect(trail.past).toEqual([view(1), narrowed]);
  });

  it("keeps manual filters during playback but skips automatic movement and identical filters", () => {
    const start = view(1);
    const first = view(1, { filter: new Set(["paste"]) });
    const second = view(1, { filter: new Set(["paste", "editor"]) });
    let trail = seeView(viewTrail(start), first, steps, true, 1000);
    trail = seeView(trail, second, steps, true, 1010);
    trail = seeView(trail, view(9, { filter: new Set(["editor", "paste"]), only: 2 }), steps, true, 1020);
    expect(trail.past).toEqual([start, first]);
    expect(previousView(trail)?.view).toEqual(first);
    expect(trail.current.n).toBe(9);
  });

  it("keeps at most fifty views", () => {
    let trail = viewTrail(view(0));
    for (let i = 1; i <= 60; i++) trail = seeView(trail, view(i * 3), [], false, i * 1000);
    expect(trail.past).toHaveLength(50);
  });
});
