import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { findForbiddenTerms } from "../../../../scripts/forbidden-terms/terms.ts";
import type { Session } from "../../../../src/client/api.ts";
import { institutionLoadingContext, institutionLoadingText, entryLoadingText } from "./institution-loading";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { brandFromBranding, readInstitutionBranding, type InstitutionBranding } from "./institution-branding";
import { InstitutionLoading } from "./InstitutionLoading";

const HOME = "/fakultet/demo/student/moji-zadaci";
const baseUrl = "https://ductura.example.invalid";
const HASH = "1913547d874960333601292df4fd16f70b82fa6067764e6cacaa823c4beb3817";
const demoBranding: InstitutionBranding = {
  shortLabel: "DEMO", universityNameHr: "Izmišljeno sveučilište", universityNameEn: "Invented University",
  logo: { url: `/api/v1/institution/branding/logo/${HASH}`, mediaType: "image/png", width: 1, height: 1, sha256: HASH, bytes: 70 },
  sourceUrl: "https://primjer.invalid/znak.png", permissionNote: "Izmišljena napomena o dopuštenju.", updatedAt: "2026-12-03T09:30:00.000Z",
};
const emptyBranding: InstitutionBranding = { shortLabel: null, universityNameHr: null, universityNameEn: null, logo: null, sourceUrl: null, permissionNote: null, updatedAt: null };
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
    expect(institutionLoadingContext(student, "/fakultet/other/student/moji-zadaci", HOME)).toBeNull();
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

  it("takes mark, university and logo from the server's answer, and the neutral mark from nothing", () => {
    const neutral = { mark: "D", university: null, officialLogo: null };
    expect(brandFromBranding(null, "hr")).toEqual(neutral);
    expect(brandFromBranding(emptyBranding, "hr")).toEqual(neutral);
    expect(brandFromBranding(demoBranding, "hr")).toEqual({ mark: "DEMO", university: "Izmišljeno sveučilište", officialLogo: { src: demoBranding.logo!.url, width: 1, height: 1 } });
    expect(brandFromBranding(demoBranding, "en").university).toBe("Invented University");
    // A language the server holds no name for shows none, never the other language.
    expect(brandFromBranding({ ...demoBranding, universityNameEn: null }, "en").university).toBeNull();
    // A logo address that is not this origin's own, or not under its own hash, is never shown.
    for (const url of ["https://elsewhere.invalid/x.png", "//elsewhere.invalid/x.png", `/${"0".repeat(64)}`]) {
      expect(brandFromBranding({ ...demoBranding, logo: { ...demoBranding.logo!, url } }, "hr").officialLogo).toBeNull();
    }
  });

  it("reads the mark through the shared client and falls back on a refusal, a failure or a wrong shape", async () => {
    const calls: string[] = [];
    const fetchImpl = async (url: URL | RequestInfo, init?: RequestInit) => { calls.push(`${init?.method} ${new URL(String(url)).pathname}`); return Response.json(demoBranding); };
    await expect(readInstitutionBranding({ baseUrl, fetchImpl })).resolves.toEqual(demoBranding);
    expect(calls).toEqual(["GET /api/v1/institution/branding"]);
    await expect(readInstitutionBranding({ baseUrl, fetchImpl: async () => Response.json(emptyBranding) })).resolves.toEqual(emptyBranding);
    for (const status of [401, 403, 503]) {
      await expect(readInstitutionBranding({ baseUrl, fetchImpl: async () => Response.json({ error: "x" }, { status }) })).resolves.toBeNull();
    }
    await expect(readInstitutionBranding({ baseUrl, fetchImpl: async () => { throw new Error("offline"); } })).resolves.toBeNull();
    await expect(readInstitutionBranding({ baseUrl, fetchImpl: async () => Response.json({ shortLabel: 1 }) })).resolves.toBeNull();
  });

  it("renders the confirmed institution with the neutral mark and no logo before any answer", () => {
    const context = institutionLoadingContext({ ...student, institutionSlug: "fpz" }, HOME, HOME)!;
    const html = renderToStaticMarkup(createElement(InstitutionLoading, { context, locale: "hr" }));
    expect(html).toContain('data-confirmed="true"');
    expect(html).toContain("Izmišljeni fakultet");
    expect(html).not.toContain("<img");
    expect(html).not.toContain("institution-branding/");
  });

  it("holds no list of institutions: the slug alone chooses nothing", () => {
    const source = readFileSync(join(import.meta.dirname, "institution-branding.ts"), "utf8");
    expect(source).not.toMatch(/(?:erf|fpz)/i);
    expect(source).not.toContain("Sveučilište u Zagrebu");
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
