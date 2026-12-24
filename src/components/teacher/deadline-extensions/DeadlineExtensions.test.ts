import { describe, expect, it } from "vitest";

import { messagesHr } from "../../../lib/i18n/messages.hr.ts";
import { findForbiddenTerms } from "../../../../scripts/forbidden-terms/terms.ts";

import { extensionsHref } from "../links.ts";

const t = messagesHr.deadlineExtensions;

describe("DeadlineExtensions (WEB-1113)", () => {
  it("links the page of an assignment", () => {
    expect(extensionsHref("00000000-0000-4000-8000-0000000000a1"))
      .toBe("/nastavnik/zadatak/00000000-0000-4000-8000-0000000000a1/produljenje");
  });

  it("uses no forbidden term (PRODUCT §5)", () => {
    const all = (v: unknown): string[] => (typeof v === "string" ? [v] : Object.values(v as object).flatMap(all));
    expect(findForbiddenTerms(all(t).join("\n"))).toEqual([]);
  });
});
