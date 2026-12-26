// @vitest-environment node
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { findForbiddenTerms } from "../../../../../../scripts/forbidden-terms/terms.ts";
import { baseOf, browserRoute, hostRoute, internalRoute, publicPage, resolve } from "../../../routes";
import { navLabel } from "../../../i18n/shell";
import { cataloguesFor } from "../../../i18n/catalogue";
import { EDGE_DOWNLOADS_MACOS, EDGE_DOWNLOADS_WINDOWS, EDGE_FOOTER } from "../landing/edge";
import { DOWNLOAD_SECTIONS, FOOTER_LINKS, INFO_PAGES, downloadsPage } from "./content.hr";
import { InfoPage } from "./InfoPage";

const BASE = baseOf("/");
const html = (page: (typeof INFO_PAGES)[number]) => renderToStaticMarkup(createElement(InfoPage, { page }));
const plain = (s: string) => s.replace(/<[^>]+>/g, " ");

describe("public information pages (D-318, DAN-1574)", () => {
  it("there are exactly the five addresses the home page and the edge lead to", () => {
    expect(INFO_PAGES.map((p) => p.path)).toEqual(["/preuzimanja", "/pomoc", "/kontakt", "/uvjeti-koristenja", "/privatnost", "/impresum"]);
    for (const path of [EDGE_FOOTER.help, EDGE_FOOTER.contact, EDGE_FOOTER.terms, EDGE_FOOTER.privacy, "/preuzimanja"]) {
      expect(INFO_PAGES.some((p) => p.path === path)).toBe(true);
    }
  });

  for (const page of INFO_PAGES) {
    describe(page.path, () => {
      it("is a public page: the edge address is its route and no session is needed", () => {
        expect(browserRoute(page.path, BASE)).toBe(page.path);
        expect(hostRoute(page.path, page.path, BASE)).toBe(page.path);
        const open = publicPage(page.path);
        expect(open?.path).toBe(page.path);
        expect(open?.label).toBe(page.title);
        expect(open?.shellWhenSignedIn).not.toBe(true);
        expect(resolve(page.path, null).kind).not.toBe("notFound");
      });

      it("opens through the host's router, and a neighbouring path is not one of the pages", () => {
        expect(internalRoute(page.path, BASE)).toBe(page.path);
        expect(internalRoute(`${page.path}-nepostojeca`, BASE)).toBeNull();
      });

      it("has a tab title", () => {
        const open = publicPage(page.path);
        expect(open === null ? null : navLabel(open, null, cataloguesFor("hr"))).toBe(page.title);
      });

      it("has one h1, a main with the skip target, one anchor target and one card per section", () => {
        const out = html(page);
        expect(out.match(/<h1/g)).toHaveLength(1);
        expect(out).toContain('id="sadrzaj"');
        expect(out.match(/<main/g)).toHaveLength(1);
        for (const section of page.sections) expect(out).toContain(`<div id="${section.id}"`);
        // The document page of the look: an index that leads to every section, in their order, and a named section each.
        const index = out.match(/<nav aria-label="[^"]+">.*?<\/nav>/s)?.[0] ?? "";
        expect([...index.matchAll(/href="#([^"]+)"/g)].map((m) => m[1])).toEqual(page.sections.map((section) => section.id));
        for (const section of page.sections) expect(out).toContain(`<section aria-labelledby="${section.id}-naslov"`);
        expect((out.match(/<section/g) ?? []).length).toBeGreaterThanOrEqual(page.sections.length);
        const ids = [...out.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
        expect(new Set(ids).size).toBe(ids.length);
        for (const [, anchor] of out.matchAll(/href="#([^"]+)"/g)) expect(ids).toContain(anchor);
      });

      it("marks itself in the footer and leads to the other pages by their edge paths", () => {
        const out = html(page);
        // /preuzimanja is reached from the home page, not from the footer.
        if (FOOTER_LINKS.some((l) => l.href === page.path)) expect(out).toContain(`href="${page.path}" aria-current="page"`);
        for (const link of FOOTER_LINKS) expect(out).toContain(`href="${link.href}"`);
      });

      it("uses no forbidden term and shows no working note", () => {
        expect(findForbiddenTerms(plain(html(page)))).toEqual([]);
        expect(findForbiddenTerms(JSON.stringify(page))).toEqual([]);
      });
    });
  }

  it("/preuzimanja has the sections the home page's Windows and macOS buttons lead to", () => {
    expect(EDGE_DOWNLOADS_WINDOWS).toBe(`/preuzimanja#${DOWNLOAD_SECTIONS.windows}`);
    expect(EDGE_DOWNLOADS_MACOS).toBe(`/preuzimanja#${DOWNLOAD_SECTIONS.macos}`);
    const out = html(downloadsPage);
    expect(out).toContain('<div id="windows"');
    expect(out).toContain('<div id="macos"');
    expect(out).toContain('href="/aplikacija/prijava" target="_top"');
    expect(out).not.toContain('href="/ulaz"');
  });

  it("invents no address, date or version, and shows no note about what is still waiting", () => {
    const all = INFO_PAGES.map((p) => plain(html(p))).join(" ");
    // PRAVO-KONTAKT: only the addresses SECURITY.md publishes.
    expect([...new Set(all.match(/[\w.-]+@[\w-]+\.[a-z]{2,}/gi))].sort()).toEqual(["kontakt@ductura.org", "privatnost@ductura.org", "sigurnost@ductura.org"]);
    const contact = INFO_PAGES.find((page) => page.path === "/kontakt");
    expect(contact && html(contact)).toContain('href="mailto:kontakt@ductura.org"');
    expect(contact && html(contact)).toContain('href="mailto:sigurnost@ductura.org"');
    expect(all).not.toMatch(/\bv?\d+\.\d+\.\d+\b/);
    expect(all).not.toMatch(/Čeka pravnika|Čeka vlasnika|Čeka odluku|Nacrt\./);
  });
});
