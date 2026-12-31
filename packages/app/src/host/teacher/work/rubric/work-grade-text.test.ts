import { describe, expect, it } from "vitest";

import { workGradeHr as t } from "./messages.hr";

describe("work grade text", () => {
  it("distinguishes the working grade in Ductura from the separate official entry in Merlin or ISVU", () => {
    expect(t.note).toContain("Radna ocjena u Ducturi");
    expect(t.note).toContain("nije konačna");
    expect(t.note).toContain("u Ducturi");
    expect(t.note).toContain("zasebno u Merlinu ili ISVU-u");
  });
});
