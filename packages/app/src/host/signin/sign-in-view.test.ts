import { describe, expect, it } from "vitest";

import { FOOTER_LINKS, signInViewOf, skipTarget } from "./sign-in-view";

const of = (query: string) => signInViewOf(new URLSearchParams(query));

describe("signInViewOf", () => {
  it("is the plain sign-in without a query or with an unknown one", () => {
    expect(of("")).toBe("signIn");
    expect(of("stanje=nepoznato&greska=x")).toBe("signIn");
    expect(of("stanje=toString&greska=constructor")).toBe("signIn");
  });
  it("reads every stanje of the prototype", () => {
    expect(of("stanje=odjava")).toBe("signedOut");
    expect(of("stanje=istekla")).toBe("expired");
    expect(of("stanje=greska")).toBe("failed");
    expect(of("stanje=nedostupno")).toBe("unavailable");
    expect(of("stanje=bezuloge")).toBe("noRole");
    expect(of("stanje=pomoc")).toBe("help");
  });
  it("maps the login route's error codes, which win over stanje", () => {
    expect(of("greska=login_failed")).toBe("failed");
    expect(of("greska=provider_unavailable")).toBe("unavailable");
    expect(of("stanje=pomoc&greska=login_failed")).toBe("failed");
  });
  it("tells a refused sign-in (login_refused, P-15) apart from a fault and from no role", () => {
    expect(of("greska=login_refused")).toBe("refused");
    expect(of("stanje=odbijeno")).toBe("refused");
    expect(of("stanje=bezuloge&greska=login_refused")).toBe("refused");
    expect(of("greska=provider_unavailable")).not.toBe(of("greska=login_refused"));
  });
});

describe("footer and skip (KA-05-WEB)", () => {
  it("has the six links of the concept, none of them an external address", () => {
    expect(FOOTER_LINKS.map((l) => l.key)).toEqual(["help", "contact", "privacy", "terms", "accessibility", "status"]);
    for (const l of FOOTER_LINKS) expect(l.path.startsWith("/")).toBe(true);
  });
  it("never sends a signed-in visitor back to the sign-in", () => {
    expect(skipTarget(null)).toBe("/");
    expect(skipTarget("/prijava")).toBe("/");
    expect(skipTarget("/student/moji-zadaci")).toBe("/student/moji-zadaci");
  });
});
