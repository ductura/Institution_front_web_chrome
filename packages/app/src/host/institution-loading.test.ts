import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { findForbiddenTerms } from "../../../../scripts/forbidden-terms/terms.ts";
import type { Session } from "../../../../src/client/api.ts";
import { institutionLoadingContext, institutionLoadingText, entryLoadingText } from "./institution-loading";
import { institutionBrand } from "./institution-branding";
import { InstitutionLoading } from "./InstitutionLoading";

const HOME = "/fakultet/demo/zadaci";
const student: Session = { role: "student", roles: ["student"], displayName: "Izmišljeni student", institution: "Izmišljeni fakultet", institutionSlug: "demo" };

describe("institution loading", () => {
  it("uses only the session institution and resolved role", () => {
    expect(institutionLoadingContext(student, HOME, HOME)).toEqual({ institution: "Izmišljeni fakultet", slug: "demo", role: "student" });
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

  it("starts with the actual Ductura mark and never renders a faculty asset before confirmation", () => {
    for (const locale of ["hr", "en"] as const) {
      const html = renderToStaticMarkup(createElement(InstitutionLoading, { context: null, locale }));
      expect(html).toContain('data-confirmed="false"');
      // Exact mark geometry is reused from the rail, rather than replaced with a spinner.
      expect(html).toContain('M38 22 C104 22 104 98 38 98');
      expect(html).toContain('role="status"');
      expect(html).toContain(entryLoadingText(locale).preparing);
      expect(html).not.toContain("<img");
      expect(html).not.toContain("institution-branding/");
      for (const value of Object.values(entryLoadingText(locale))) expect(findForbiddenTerms(value, locale)).toEqual([]);
    }
  });

  it("uses pilot display profiles and neutral fallback, with local logos only", () => {
    expect(institutionBrand("erf", "hr").mark).toBe("ERF");
    expect(institutionBrand("fpz", "hr").mark).toBe("FPZ");
    for (const slug of ["uniri", "unknown", "__proto__", "constructor"]) {
      expect(institutionBrand(slug, "hr")).toEqual({ mark: "D", university: null, officialLogo: null });
    }
    expect(institutionBrand("erf", "hr").officialLogo?.src).toBe("/aplikacija/institution-branding/erf.png");
    expect(institutionBrand("fpz", "hr").officialLogo?.src).toBe("/aplikacija/institution-branding/fpz.png");
    const context = institutionLoadingContext({ ...student, institutionSlug: "fpz" }, HOME, HOME)!;
    const html = renderToStaticMarkup(createElement(InstitutionLoading, { context, locale: "hr" }));
    expect(html).toContain("/aplikacija/institution-branding/fpz.png");
    expect(html).toContain('data-confirmed="true"');
    expect(html).not.toContain("https://www.fpz");
  });

  it("names the university per language and never shows Croatian text in English", () => {
    expect(institutionBrand("fpz", "hr").university).toBe("Sveučilište u Zagrebu");
    expect(institutionBrand("erf", "en").university).toBe("University of Zagreb");
    const context = institutionLoadingContext({ ...student, institutionSlug: "erf" }, HOME, HOME)!;
    const en = renderToStaticMarkup(createElement(InstitutionLoading, { context, locale: "en" }));
    expect(en).toContain("University of Zagreb");
    expect(en).not.toContain("Sveučilište u Zagrebu");
    const hr = renderToStaticMarkup(createElement(InstitutionLoading, { context, locale: "hr" }));
    expect(hr).toContain("Sveučilište u Zagrebu");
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
