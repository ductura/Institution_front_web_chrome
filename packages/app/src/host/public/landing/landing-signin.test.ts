// @vitest-environment node
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { Download, SiteFooter } from "./Download";
import { EDGE_FOOTER, EDGE_LINK, EDGE_SIGN_IN } from "./edge";
import { Landing } from "./Landing";
import { SiteHeader } from "./SiteHeader";

// Public sign-in opens the one application sign-in screen directly. The logo,
// download and footer links keep the edge's absolute paths, and the landing
// has no link to the administration.
const anchors = (html: string) =>
  [...html.matchAll(/<a ([^>]*)>([\s\S]*?)<\/a>/g)].map((m) => ({
    href: /href="([^"]*)"/.exec(m[1] ?? "")?.[1] ?? "",
    target: /target="([^"]*)"/.exec(m[1] ?? "")?.[1],
    text: (m[2] ?? "").replace(/<[^>]*>/g, "").trim(),
  }));
const hrefs = (html: string) => anchors(html).map((a) => a.href);

describe("landing links (DAN-1574)", () => {
  for (const base of ["/aplikacija", "/app/web", "/app/chrome", ""]) {
    it(`sign-in buttons open the application sign-in directly under base "${base}"`, () => {
      const links = hrefs(renderToStaticMarkup(createElement(Landing, { base })));
      expect(EDGE_SIGN_IN).toBe("/aplikacija/prijava");
      expect(links.filter((h) => h === EDGE_SIGN_IN)).toHaveLength(3);
      expect(links.filter((h) => h === "/kontakt#ustanove")).toHaveLength(1);
      expect(links.filter((h) => h.includes("/ulaz"))).toEqual([]);
      expect(links.filter((h) => h.includes("/prijava") && h !== EDGE_SIGN_IN)).toEqual([]);
      expect(links.filter((h) => /^\/app(?:\/|$)/.test(h) || h.includes("naslovnica"))).toEqual([]);
    });
  }

  it("the Download link to the browser opens the same sign-in screen directly", () => {
    const links = hrefs(renderToStaticMarkup(createElement(Download)));
    expect(links).toContain("/aplikacija/prijava");
    expect(links).not.toContain("/ulaz");
  });

  it("the header logo goes to / and Preuzmi to /preuzimanja", () => {
    const a = anchors(renderToStaticMarkup(createElement(SiteHeader)));
    expect(a[0]).toMatchObject({ href: "/", target: "_top" });
    expect(a.find((x) => x.href === "/preuzimanja")).toMatchObject({ target: "_top" });
    expect(a.filter((x) => x.href === "#preuzmi")).toEqual([]);
  });

  it("the Download buttons lead to the Windows and macOS sections of /preuzimanja", () => {
    const a = anchors(renderToStaticMarkup(createElement(Download)));
    expect(a.filter((x) => x.href === "/preuzimanja#windows")).toHaveLength(1);
    expect(a.filter((x) => x.href === "/preuzimanja#macos")).toHaveLength(1);
    expect(a.filter((x) => x.href === "#")).toEqual([]);
  });

  it("the footer: logo to /, seven links to the absolute edge paths", () => {
    const a = anchors(renderToStaticMarkup(createElement(SiteFooter)));
    expect(a[0]).toMatchObject({ href: "/", target: "_top" });
    expect(a.slice(1).map((x) => x.href)).toEqual([
      "/kontakt",
      "/kontakt",
      "/privatnost",
      "/uvjeti-koristenja",
      "/pristupacnost",
      "/stanje",
      "/impresum",
    ]);
    expect(a.every((x) => x.target === "_top")).toBe(true);
    expect(Object.values(EDGE_FOOTER)).toHaveLength(7);
  });

  it("has no link to the administration", () => {
    const links = hrefs(renderToStaticMarkup(createElement(Landing, { base: "/app/web" })));
    expect(links.filter((h) => /admin|ustanova|operater/.test(h))).toEqual([]);
  });
});

describe("edge link", () => {
  it("is left to the browser by the host and fully loads the application sign-in screen", () => {
    expect(EDGE_LINK).toEqual({ href: "/aplikacija/prijava", target: "_top" });
    const html = renderToStaticMarkup(createElement(Landing, { base: "/app/web" }));
    expect(anchors(html).filter((a) => a.href === EDGE_SIGN_IN && a.target === "_top")).toHaveLength(3);
  });
});
