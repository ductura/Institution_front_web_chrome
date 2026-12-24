import { describe, expect, it } from "vitest";

import { replayStart } from "./start";

describe("the step a replay opens on for a saved revision", () => {
  it("maps only the last step of the exact verified segment, even across a gap", () => {
    const changes = [0, 0, 0, 2, 2, 3].map((segment, i) => ({ index: i + 1, segment, blockIds: [] }));
    const start = (revision: number) => replayStart({ kind: "revision", revision }, changes, []);
    expect(start(1)).toEqual({ index: 3, paragraph: null });
    expect(start(2)).toBeNull();
    expect(start(3)).toEqual({ index: 5, paragraph: null });
    expect(start(4)).toEqual({ index: 6, paragraph: null });
    expect(start(5)).toBeNull();
    expect(start(0)).toBeNull();
    expect(replayStart({ kind: "revision", revision: 1 }, [], [])).toBeNull();
  });
});
