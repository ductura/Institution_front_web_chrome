import { describe, expect, it } from "vitest";

import { findForbiddenTerms } from "../../../../../../scripts/forbidden-terms/terms.ts";
import { directEditSettingMessages } from "../../student/direct-edit-setting/messages.hr";
import { directEditMessages } from "./messages.hr";

describe("direct-edit texts", () => {
  it("hold no forbidden term (Ductus PRODUCT §5)", () => {
    for (const set of [directEditSettingMessages, directEditMessages])
      for (const value of Object.values(set))
        expect(findForbiddenTerms(typeof value === "string" ? value : value("jedno", "drugo"), "hr")).toEqual([]);
  });

  it("never call a sent edit saved: only the student's own publish puts it into the work", () => {
    for (const value of Object.values(directEditMessages))
      expect(typeof value === "string" ? value : value("jedno", "drugo")).not.toMatch(/spremlj|spremi/iu);
  });
});
