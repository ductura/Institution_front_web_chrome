import { describe, expect, it } from "vitest";

import { eventDisputeText } from "../../student/event-dispute/messages.hr";
import { objectionHr } from "./messages.hr";

// OC-245: the two kinds of complaint each say which one they are and where the other one goes.
describe("kinds of complaint", () => {
  it("points from the assessment objection to the record and back", () => {
    expect(objectionHr.heading).toContain("procjenu");
    expect(objectionHr.otherKind).toContain("u zapisu");
    expect(eventDisputeText.hint).toContain("nije prigovor na procjenu");
  });
});
