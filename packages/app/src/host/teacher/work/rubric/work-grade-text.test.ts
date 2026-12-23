import { describe, expect, it } from "vitest";

import { workGradeHr as t } from "./messages.hr";

describe("work grade text", () => {
  it("the text calls the grade working and points to ISVU", () => {
    expect(t.note).toMatch(/radna/);
    expect(t.note).toMatch(/ISVU/);
  });
});
