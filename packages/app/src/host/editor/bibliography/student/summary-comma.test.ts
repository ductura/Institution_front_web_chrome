import { describe, expect, it } from "vitest";

import { bibliographyStudentHr } from "./messages.hr";

describe("the summary line of the student's literature", () => {
  it("joins its parts with a comma, never a middle dot", () => {
    expect(bibliographyStudentHr.summary(4, 3, 2)).toBe("4 izvora, citirano 3, s potvrdom 2");
    expect(bibliographyStudentHr.summaryNoProofs(4, 3)).toBe("4 izvora, citirano 3");
  });
});
