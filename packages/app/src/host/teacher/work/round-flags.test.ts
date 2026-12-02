import { describe, expect, it } from "vitest";

import { roundFlagsOf } from "./RoundButton";

const els = (open: number) => ({ blocks: [{ id: "b", type: "paragraph", pieces: Array.from({ length: open }, () => ({ kind: "open" as const })) }], notes: [], hasElements: true }) as never;

describe("roundFlagsOf (ED-CIJELI D34)", () => {
  it("is null when neither the elements nor the gaps were read", () => {
    expect(roundFlagsOf(null, null)).toBeNull();
  });
  it("is an empty list when the page read both and found nothing", () => {
    expect(roundFlagsOf(els(0), 0)).toEqual([]);
  });
  it("counts the open places and the gaps with Croatian plurals", () => {
    expect(roundFlagsOf(els(2), 1)).toEqual([
      { count: 2, text: "navoda upućuju na izvor kojeg nema" },
      { count: 1, text: "mjesto je označeno za provjeru" },
    ]);
  });
});
