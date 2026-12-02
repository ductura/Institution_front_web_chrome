import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { findForbiddenTerms } from "../../../../scripts/forbidden-terms/terms.ts";
import type { Session } from "../../../../src/client/api.ts";
import { institutionLoadingContext, institutionLoadingText } from "./institution-loading";
import { InstitutionLoading } from "./InstitutionLoading";

const HOME = "/fakultet/demo/zadaci";
const student: Session = { role: "student", roles: ["student"], displayName: "Izmišljeni student", institution: "Izmišljeni fakultet", institutionSlug: "demo" };

describe("institution loading", () => {
  it("uses only the session institution and resolved role", () => {
    expect(institutionLoadingContext(student, HOME, HOME)).toEqual({ institution: "Izmišljeni fakultet", role: "student" });
    expect(institutionLoadingContext({ ...student, role: "teacher", roles: ["teacher"] }, HOME, HOME)?.role).toBe("teacher");
  });

  it("stays neutral before resolution and for other destinations or roles", () => {
    expect(institutionLoadingContext(null, HOME, HOME)).toBeNull();
    expect(institutionLoadingContext({ ...student, institutionSlug: null }, HOME, HOME)).toBeNull();
    expect(institutionLoadingContext({ ...student, institution: " " }, HOME, HOME)).toBeNull();
    expect(institutionLoadingContext({ ...student, role: "institution_admin" }, HOME, HOME)).toBeNull();
    expect(institutionLoadingContext(student, "/fakultet/other/zadaci", HOME)).toBeNull();
    expect(institutionLoadingContext(student, null, HOME)).toBeNull();
  });

  it("shows localized role and institution without personal name", () => {
    const context = institutionLoadingContext(student, HOME, HOME)!;
    for (const locale of ["hr", "en"] as const) {
      const html = renderToStaticMarkup(createElement(InstitutionLoading, { context, locale }));
      expect(html).toContain("Izmišljeni fakultet");
      const t = institutionLoadingText(context, locale);
      expect(html).toContain(t.role);
      for (const value of Object.values(t)) expect(findForbiddenTerms(value, locale)).toEqual([]);
      expect(html).toContain('role="status"');
      expect(html).toContain('aria-busy="true"');
      expect(html).not.toContain(student.displayName);
      expect(html).not.toContain("100%");
    }
  });
});
